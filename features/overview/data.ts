import "server-only";

import { and, count, desc, eq, gte, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { calls, campaigns, conversions, leads } from "@/db/schema";
import { getWorkspaceAccess } from "@/lib/authorization";

export async function getOverview(days: number) {
  const access = await getWorkspaceAccess();
  if (!access?.active) return null;
  const organizationId = access.active.id;
  const since = new Date(Date.now() - days * 86_400_000);
  const cohort = and(eq(leads.organizationId, organizationId), isNull(leads.deletedAt), gte(leads.createdAt, since));
  const [stages, recent, callCount, campaignCount, received] = await Promise.all([
    db.select({ status: leads.status, total: count() }).from(leads).where(cohort).groupBy(leads.status),
    db.select({
      id: leads.id, firstName: leads.firstName, lastName: leads.lastName,
      product: leads.productInterest, source: leads.acquisitionSource, status: leads.status,
      createdAt: leads.createdAt, simulated: sql<boolean>`${leads.metadata}->>'simulated' = 'true'`,
    }).from(leads).where(cohort).orderBy(desc(leads.createdAt), desc(leads.id)).limit(6),
    db.$count(calls, and(eq(calls.organizationId, organizationId), eq(calls.status, "completed"), gte(calls.endedAt, since))),
    db.$count(campaigns, and(eq(campaigns.organizationId, organizationId), eq(campaigns.status, "active"))),
    db.select({
      kind: conversions.verificationStatus,
      total: sql<number>`count(distinct ${conversions.leadId})::integer`,
    }).from(conversions).innerJoin(leads, eq(conversions.leadId, leads.id)).where(
      and(cohort, eq(conversions.organizationId, organizationId), gte(conversions.createdAt, since)),
    ).groupBy(conversions.verificationStatus),
  ]);
  return {
    organizationName: access.active.name,
    stages,
    recent,
    callCount,
    campaignCount,
    total: stages.reduce((sum, stage) => sum + stage.total, 0),
    verified: received.find(({ kind }) => kind === "verified")?.total ?? 0,
    simulated: received.find(({ kind }) => kind === "simulated")?.total ?? 0,
  };
}
