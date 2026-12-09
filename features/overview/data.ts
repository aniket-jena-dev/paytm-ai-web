import "server-only";

import { and, count, desc, eq, gte, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { calls, campaigns, conversions, leads } from "@/db/schema";
import { getWorkspaceAccess } from "@/lib/authorization";
import { simulatedCall } from "@/features/voice/call-records";
import { leadSummary, sampleLead } from "@/features/leads/data";

export async function getOverview(days: number) {
  const access = await getWorkspaceAccess();
  if (!access?.active) return null;
  const organizationId = access.active.id;
  const since = new Date(Date.now() - days * 86_400_000);
  const cohort = and(eq(leads.organizationId, organizationId), isNull(leads.deletedAt), gte(leads.createdAt, since));
  const [stages, recent, callCount, campaignCount, received] = await Promise.all([
    db.select({ status: leads.status, total: count(),
      realTotal: sql<number>`count(*) filter (where not (${sampleLead}))::integer`,
    }).from(leads).where(cohort).groupBy(leads.status),
    db.select(leadSummary).from(leads).where(cohort).orderBy(desc(leads.createdAt), desc(leads.id)).limit(6),
    db.$count(calls, and(eq(calls.organizationId, organizationId), eq(calls.kind, "production"), eq(calls.status, "completed"), gte(calls.endedAt, since), sql`not (${simulatedCall})`)),
    db.$count(campaigns, and(eq(campaigns.organizationId, organizationId), eq(campaigns.status, "active"))),
    db.select({
      kind: conversions.verificationStatus,
      total: sql<number>`count(distinct ${conversions.leadId})::integer`,
    }).from(conversions).innerJoin(leads, eq(conversions.leadId, leads.id)).where(
      and(cohort, eq(conversions.organizationId, organizationId), gte(conversions.createdAt, since),
        sql`(${conversions.verificationStatus} <> 'verified' or not (${sampleLead}))`),
    ).groupBy(conversions.verificationStatus),
  ]);
  return {
    stages,
    recent,
    callCount,
    campaignCount,
    total: stages.reduce((sum, stage) => sum + stage.total, 0),
    realTotal: stages.reduce((sum, stage) => sum + stage.realTotal, 0),
    verified: received.find(({ kind }) => kind === "verified")?.total ?? 0,
    simulated: received.find(({ kind }) => kind === "simulated")?.total ?? 0,
  };
}
