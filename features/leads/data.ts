import "server-only";

import { and, asc, count, desc, eq, isNull, sql, type SQLWrapper } from "drizzle-orm";
import { db } from "@/db";
import { calls, campaignPreviewLeads, campaigns, contactImports, doNotCall, leads, member, user } from "@/db/schema";
import { getWorkspaceAccess } from "@/lib/authorization";

import { leadScope, voiceEligibility } from "./audience";
import type { AudienceFilters } from "./filters";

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

export async function getLeadPage(requestedPage: number, filters: AudienceFilters, sort: string) {
  const access = await getWorkspaceAccess();
  if (!access?.active) return null;
  const organizationId = access.active.id;
  const scope = leadScope(organizationId, {});
  const where = leadScope(organizationId, filters);
  const eligible = voiceEligibility(organizationId);
  const order = sort === "oldest" ? asc(leads.createdAt) : sort === "score" ? sql`${leads.score} desc nulls last` : sql`${leads.createdAt} desc nulls last`;
  const loadPage = (page: number) => db.select({ ...leadSummary, phone: leads.phone, email: leads.email,
    score: leads.score, substage: leads.substage, voice: eligible, owner: user.name,
    campaignId: campaigns.id, campaignName: campaigns.name,
  }).from(leads)
    .leftJoin(member, and(eq(member.organizationId, organizationId), eq(member.userId, leads.assignedUserId)))
    .leftJoin(user, eq(user.id, member.userId))
    .leftJoin(campaigns, and(eq(campaigns.organizationId, organizationId), eq(campaigns.id, leads.campaignId)))
    .where(where).orderBy(order, sql`${leads.id} desc nulls last`).limit(pageSize).offset((page - 1) * pageSize);
  const values = (column: SQLWrapper) =>
    sql<string[]>`coalesce(array_agg(distinct ${column} order by ${column}) filter (where ${column} <> ''), '{}')`;
  const facets = { stages: values(leads.status), products: values(leads.productInterest), sources: values(leads.acquisitionSource) };
  const totals = {
    total: count(),
    // With an eligibility filter every matching row already has the same result.
    ready: filters.voice ? (filters.voice === "eligible" ? count() : sql<number>`0`)
      : sql<number>`count(*) filter (where ${eligible} = 'eligible')::int`,
    imported: sql<number>`count(*) filter (where ${leads.acquisitionSource} = 'file_import')::int`,
  };
  const target = Math.max(1, Math.min(requestedPage, 1000000));
  // Reduce repeated values before sorting workspace-wide options on each search.
  const distinctFacets = db.selectDistinct({ stage: leads.status, product: leads.productInterest, source: leads.acquisitionSource })
    .from(leads).where(scope).as("facets");
  const summary = Object.keys(filters).length
    ? Promise.all([db.select({ stages: values(distinctFacets.stage), products: values(distinctFacets.product),
      sources: values(distinctFacets.source) }).from(distinctFacets), db.select(totals).from(leads).where(where)])
      .then(([[options], [counts]]) => ({ ...options, counts }))
    : db.select({ ...facets, ...totals }).from(leads).where(scope)
      .then(([{ stages, products, sources, ...counts }]) => ({ stages, products, sources, counts }));
  const [{ counts, ...options }, batches, attributed, requested] = await Promise.all([
    summary,
    db.select({ id: contactImports.id, name: contactImports.filename, createdAt: contactImports.createdAt })
      .from(contactImports).where(eq(contactImports.organizationId, organizationId))
      .orderBy(...(filters.batch ? [desc(eq(contactImports.id, filters.batch))] : []), desc(contactImports.createdAt)).limit(100),
    db.select({ id: campaigns.id, name: campaigns.name }).from(campaigns)
      .where(eq(campaigns.organizationId, organizationId)).orderBy(asc(campaigns.name)),
    loadPage(target),
  ]);
  const pageCount = Math.max(1, Math.ceil(counts.total / pageSize));
  const page = Math.min(target, pageCount);
  const records = page === target ? requested : await loadPage(page);
  return { pageCount, page, records, counts, ...options, batches, attributed };
}

export async function getLead(id: string) {
  const access = await getWorkspaceAccess();
  if (!access?.active || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return null;
  const [lead] = await db.select({
    ...leadSummary, assignedUserId: leads.assignedUserId, substage: leads.substage, updatedAt: leads.updatedAt, email: leads.email, phone: leads.phone, preferredLanguage: leads.preferredLanguage,
    score: leads.score, metadata: leads.metadata, campaignId: campaigns.id, campaignName: campaigns.name, voice: voiceEligibility(access.active.id),
    blockId: doNotCall.id,
  }).from(leads).leftJoin(campaigns, and(eq(campaigns.organizationId, access.active.id), eq(campaigns.id, leads.campaignId)))
    .leftJoin(doNotCall, and(eq(doNotCall.organizationId, access.active.id), eq(doNotCall.phone, leads.phone)))
    .where(and(eq(leads.organizationId, access.active.id), eq(leads.id, id), isNull(leads.deletedAt)));
  if (!lead) return null;
  const runs = await db.select({ id: campaigns.id, name: campaigns.name, result: campaignPreviewLeads.result, simulation: calls.outcome })
    .from(campaignPreviewLeads).innerJoin(campaigns, and(eq(campaigns.organizationId, access.active.id),
      eq(campaigns.id, campaignPreviewLeads.campaignId)))
    .leftJoin(calls, and(eq(calls.organizationId, access.active.id), eq(calls.campaignId, campaigns.id),
      eq(calls.kind, "phone_test"), eq(calls.leadId, id))).where(and(eq(campaignPreviewLeads.organizationId, access.active.id),
      eq(campaignPreviewLeads.leadId, id))).orderBy(desc(campaigns.createdAt));
  return { ...lead, runs };
}
