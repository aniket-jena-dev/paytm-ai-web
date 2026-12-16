import "server-only";

import { and, count, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { calls, campaigns, conversions, leads } from "@/db/schema";
import { getWorkspaceAccess } from "@/lib/authorization";
import { simulatedCall } from "@/features/voice/call-records";
import { leadSummary, sampleLead } from "@/features/leads/data";

export async function getOverview(days: number) {
  const access = await getWorkspaceAccess();
  if (!access?.active) return null;
  const organizationId = access.active.id;
  const now = new Date();
  const since = new Date(now.getTime() - days * 86_400_000);
  const cohort = and(eq(leads.organizationId, organizationId), isNull(leads.deletedAt),
    gte(leads.createdAt, since), lte(leads.createdAt, now));
  // Aggregate before joining. Multiple conversion events for a lead must
  // never multiply pipeline counts or push the verified rate past 100%.
  const events = db.select({
    leadId: conversions.leadId,
    verified: sql<boolean>`bool_or(${conversions.verificationStatus} = 'verified')`.as("verified"),
    simulated: sql<boolean>`bool_or(${conversions.verificationStatus} = 'simulated')`.as("simulated"),
  }).from(conversions).where(and(eq(conversions.organizationId, organizationId),
    inArray(conversions.verificationStatus, ["verified", "simulated"]),
    gte(conversions.createdAt, since), lte(conversions.createdAt, now),
  )).groupBy(conversions.leadId).as("events");
  const [stages, recent, [activity]] = await Promise.all([
    db.select({ status: leads.status, total: count(),
      realTotal: sql<number>`count(*) filter (where not (${sampleLead}))::integer`,
      verified: sql<number>`count(*) filter (where ${events.verified} and not (${sampleLead}))::integer`,
      simulated: sql<number>`count(*) filter (where ${events.simulated})::integer`,
    }).from(leads).leftJoin(events, eq(events.leadId, leads.id)).where(cohort).groupBy(leads.status),
    db.select(leadSummary).from(leads).where(cohort)
      .orderBy(sql`${leads.createdAt} desc nulls last`, sql`${leads.id} desc nulls last`).limit(6),
    db.select({
      callCount: db.$count(calls, and(eq(calls.organizationId, organizationId), eq(calls.kind, "production"),
        eq(calls.status, "completed"), gte(calls.endedAt, since), lte(calls.endedAt, now), sql`not (${simulatedCall})`)),
      campaignCount: sql<number>`count(*) filter (where ${campaigns.status} = 'active')::int`,
      running: sql<number>`count(*) filter (where ${campaigns.status} = 'preview_running')::int`,
      paused: sql<number>`count(*) filter (where ${campaigns.status} = 'preview_paused')::int`,
    }).from(campaigns).where(eq(campaigns.organizationId, organizationId)),
  ]);
  return {
    stages,
    recent,
    ...activity,
    total: stages.reduce((sum, stage) => sum + stage.total, 0),
    realTotal: stages.reduce((sum, stage) => sum + stage.realTotal, 0),
    verified: stages.reduce((sum, stage) => sum + stage.verified, 0),
    simulated: stages.reduce((sum, stage) => sum + stage.simulated, 0),
  };
}
