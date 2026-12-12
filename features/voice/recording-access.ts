import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { calls, leads, member, organization } from "@/db/schema";
import { canAccess, readPolicy } from "@/lib/workspace-policy";
import { browserRecordingKey } from "./contract";

// The current service retrieves WAVs by call UUID and derives the object key itself.
const linkedLead = and(eq(leads.id, calls.leadId), eq(leads.organizationId, calls.organizationId), isNull(leads.deletedAt));
const shareable = or(and(isNull(calls.leadId), eq(calls.kind, "browser_test")), eq(leads.id, calls.leadId));
const digest = (secret: string) => createHash("sha256").update(secret).digest("hex");

export async function findRecording(organizationId: string, id: string) {
  const [row] = await db.select({ id: calls.id }).from(calls).leftJoin(leads, linkedLead)
    .where(and(eq(calls.organizationId, organizationId), eq(calls.id, id),
      eq(calls.recordingObjectKey, browserRecordingKey(id)),
      shareable));
  return row;
}

export async function changeRecordingLink(organizationId: string, userId: string, id: string, revoke: boolean) {
  return db.transaction(async tx => {
    const [locked] = await tx.select({ metadata: organization.metadata }).from(organization).where(eq(organization.id, organizationId)).for("update");
    const [actor] = await tx.select({ role: member.role }).from(member)
      .where(and(eq(member.organizationId, organizationId), eq(member.userId, userId)));
    if (!locked || !canAccess(actor?.role, "calls:share", readPolicy(locked.metadata))) return null;
    const [call] = await tx.select({ id: calls.id }).from(calls).leftJoin(leads, linkedLead)
      .where(and(shareable, eq(calls.organizationId, organizationId), eq(calls.id, id),
        eq(calls.recordingObjectKey, browserRecordingKey(id)))).for("update", { of: calls });
    if (!call) return null;
    const token = revoke ? null : randomBytes(32).toString("base64url");
    await tx.update(calls).set({
      shareDigest: token && digest(token),
      shareExpiresAt: token ? sql`now() + interval '1 hour'` : null,
    }).where(and(eq(calls.id, id), eq(calls.organizationId, organizationId)));
    return { token };
  });
}

export async function resolveRecordingLink(token: string) {
  const [call] = await db.select({ id: calls.id, key: calls.recordingObjectKey })
    .from(calls).leftJoin(leads, linkedLead)
    .where(and(shareable, eq(calls.shareDigest, digest(token)), gt(calls.shareExpiresAt, sql`now()`)));
  return call && call.key === browserRecordingKey(call.id) ? call.id : null;
}
