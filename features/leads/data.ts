import "server-only";

import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { leads } from "@/db/schema";
import { getWorkspaceAccess } from "@/lib/authorization";

export const sampleLead = sql<boolean>`coalesce(${leads.metadata}->>'simulated', '') = 'true'`;

export const leadSummary = {
  id: leads.id,
  firstName: leads.firstName,
  lastName: leads.lastName,
  product: leads.productInterest,
  source: leads.acquisitionSource,
  status: leads.status,
  createdAt: leads.createdAt,
  simulated: sampleLead,
};

export type LeadSummary = Pick<typeof leads.$inferSelect, "id" | "firstName" | "lastName" | "status" | "createdAt"> & {
  product: string | null;
  source: string | null;
  simulated: boolean;
};

const pageSize = 20;

export async function getLeadPage(requestedPage: number) {
  const access = await getWorkspaceAccess();
  if (!access?.active) return null;
  const where = and(eq(leads.organizationId, access.active.id), isNull(leads.deletedAt));
  const total = await db.$count(leads, where);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, pageCount);
  const records = await db.select(leadSummary).from(leads).where(where)
    .orderBy(desc(leads.createdAt), desc(leads.id)).limit(pageSize).offset((page - 1) * pageSize);
  return { pageCount, page, records };
}

export async function getLead(id: string) {
  const access = await getWorkspaceAccess();
  if (!access?.active || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return null;
  const [lead] = await db.select({
    ...leadSummary, email: leads.email, phone: leads.phone, preferredLanguage: leads.preferredLanguage,
  }).from(leads).where(and(eq(leads.organizationId, access.active.id), eq(leads.id, id), isNull(leads.deletedAt)));
  return lead ?? null;
}
