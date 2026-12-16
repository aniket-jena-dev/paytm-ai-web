import "server-only";

import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { contactImports, leads, member, organization } from "@/db/schema";
import { getServerEnvironment } from "@/lib/env";
import { canAccess, readPolicy } from "@/lib/workspace-policy";
import { ImportError, importOptions, type ContactFile, type ImportOptions, type ImportReceipt, type ReviewedRow } from "./contract";
import { prepareImport, reviewRows, summarize } from "./review";

const PREVIEW_LIFETIME_MS = 30 * 60_000;
const MAX_MATCH_ROWS = 5_000;
const AUTHENTICATED_SOURCE = "file_import";

const previewSchema = z.strictObject({
  batchId: z.uuid(),
  expires: z.number().int(),
  organizationId: z.uuid(),
  operatorId: z.uuid(),
  filename: z.string().min(1).max(200),
  fileHash: z.string().length(64),
  reviewHash: z.string().length(64),
  options: importOptions,
});

type Preview = z.infer<typeof previewSchema>;
type Workspace = { organizationId: string; user: { id: string } };

export class StaleImportError extends Error {}

function sha(text: string) {
  return createHash("sha256").update(text).digest("hex");
}

function signature(encoded: string) {
  return createHmac("sha256", getServerEnvironment().BETTER_AUTH_SECRET)
    .update("pai-contact-preview-v1.").update(encoded).digest();
}

function signPreview(value: Preview) {
  const encoded = Buffer.from(JSON.stringify(value)).toString("base64url");
  return encoded + "." + signature(encoded).toString("base64url");
}

export function verifyPreview(token: string, workspace: Workspace) {
  try {
    const [encoded, signed, ...rest] = token.split(".");
    if (rest.length || !encoded || !signed || token.length > 2_500) throw new Error();
    const supplied = Buffer.from(signed, "base64url");
    const expected = signature(encoded);
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) throw new Error();
    const preview = previewSchema.parse(JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")));
    if (preview.organizationId !== workspace.organizationId || preview.operatorId !== workspace.user.id ||
      preview.expires < Date.now()) throw new Error();
    return preview;
  } catch {
    throw new StaleImportError("This preview is expired or belongs to a different workspace. Create a new preview.");
  }
}

export function recentContactImports(organizationId: string) {
  return db.select({
    id: contactImports.id, filename: contactImports.filename, sheet: contactImports.sheet,
    imported: contactImports.imported, duplicates: contactImports.duplicate,
    review: contactImports.review, createdAt: contactImports.createdAt,
  }).from(contactImports).where(eq(contactImports.organizationId, organizationId))
    .orderBy(desc(contactImports.createdAt), desc(contactImports.id)).limit(5);
}

async function classify(connection: Pick<typeof db, "select">, workspaceId: string, prepared: ReturnType<typeof prepareImport>) {
  const { rows, keys, country } = prepared;
  if (!keys.phones.length && !keys.emails.length) return rows;

  const matches = await connection.select({
    id: leads.id,
    email: leads.email,
    phone: leads.phone,
    deletedAt: leads.deletedAt,
  }).from(leads).where(and(
    eq(leads.organizationId, workspaceId),
    or(
      keys.phones.length ? inArray(sql<string>`regexp_replace(${leads.phone}, '[^0-9]', '', 'g')`, keys.phones) : undefined,
      keys.emails.length ? inArray(sql<string>`lower(btrim(${leads.email}))`, keys.emails) : undefined,
    ),
  )).limit(MAX_MATCH_ROWS + 1);

  if (matches.length > MAX_MATCH_ROWS) throw new ImportError("Too many existing contacts match this file. Import a smaller group.");
  return reviewRows(rows, matches, country);
}

const fingerprintReview = (rows: ReviewedRow[]) => sha(JSON.stringify(
  rows.map(({ row, status, reason }) => [row, status, reason]),
));

export async function createContactPreview(workspace: Workspace, file: ContactFile, options: ImportOptions) {
  const rows = await classify(db, workspace.organizationId, prepareImport(file, options));
  return {
    token: signPreview({
      batchId: randomUUID(), expires: Date.now() + PREVIEW_LIFETIME_MS, organizationId: workspace.organizationId,
      operatorId: workspace.user.id, filename: file.name, fileHash: file.fingerprint, options,
      reviewHash: fingerprintReview(rows),
    }),
    rows: rows.map(({ row, status, reason, name, phone, email, customFields }) => ({ row, status, reason, name, phone, email, customFields })),
    summary: summarize(rows),
  };
}

export async function confirmContactImport(workspace: Workspace, file: ContactFile, preview: Preview): Promise<{ receipt: ImportReceipt; created: boolean }> {
  const { organizationId } = workspace;
  if (file.fingerprint !== preview.fileHash || file.name !== preview.filename) {
    throw new StaleImportError("This file differs from the reviewed version. Create a new preview.");
  }

  // Only the workspace lookup and write need serialization. Parse, normalize
  // and build lookup keys before waiting for a database connection or lock.
  const prepared = prepareImport(file, preview.options);
  return db.transaction(async (tx) => {
    // Serialize imports within this tenant so concurrent confirmations see earlier inserts.
    const [locked] = await tx.select({ metadata: organization.metadata }).from(organization).where(eq(organization.id, organizationId)).for("update");
    const [membership] = await tx.select({ role: member.role }).from(member).where(and(
      eq(member.organizationId, organizationId), eq(member.userId, workspace.user.id),
    ));
    if (!membership || !locked || !canAccess(membership.role, "contacts:import", readPolicy(locked.metadata))) {
      throw new StaleImportError("Your workspace access changed. Reload the page.");
    }

    const [existing] = await tx.select({
      batchId: contactImports.id, imported: contactImports.imported, duplicated: contactImports.duplicate,
      review: contactImports.review,
    }).from(contactImports).where(and(
      eq(contactImports.organizationId, organizationId), eq(contactImports.id, preview.batchId),
    ));
    if (existing) return { created: false, receipt: {
      batchId: existing.batchId, imported: existing.imported, duplicate: existing.duplicated, review: existing.review,
    } };

    const rows = await classify(tx, organizationId, prepared);
    if (fingerprintReview(rows) !== preview.reviewHash) {
      throw new StaleImportError("Workspace contacts changed after this preview. Review the file again before importing.");
    }

    const accepted = rows.flatMap((row) => row.status === "ready" && row.contact ? [row.contact] : []);
    if (!accepted.length) throw new ImportError("No rows are ready to import.");
    const sheet = file.sheets[file.selectedSheet - 1].slice(0, 120);
    await tx.insert(leads).values(accepted.map(({ row, customFields, ...contact }) => ({
      ...contact, organizationId, acquisitionSource: AUTHENTICATED_SOURCE,
      metadata: { customFields, contactImport: { batchId: preview.batchId, filename: file.name, sheet, row } },
    })));

    const { duplicate, review } = summarize(rows);
    const receipt = { batchId: preview.batchId, imported: accepted.length, duplicate, review };
    await tx.insert(contactImports).values({
      id: receipt.batchId, organizationId, operatorId: workspace.user.id, filename: file.name, sheet,
      imported: receipt.imported, duplicate, review,
    });
    return { created: true, receipt };
  });
}
