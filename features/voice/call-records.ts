import "server-only";

import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { agents, calls, campaigns, leads } from "@/db/schema";
import { pageSize } from "@/lib/directory";

export const simulatedCall = sql<boolean>`coalesce(${calls.extractedData}->>'simulated', '') = 'true'`;
export const captureRequested = sql<boolean>`coalesce(${calls.extractedData}->>'captureRequested', '') = 'true'`;
export const transcriptRequested = sql<boolean>`coalesce(${calls.extractedData}->>'transcriptRequested', '') = 'true'`;

const snapshotName = sql<string | null>`${calls.testConfiguration}->>'name'`;
const callStatus = sql<string>`case
  when ${calls.kind} = 'ivr_test' and ${calls.status} = 'connecting' and ${calls.startedAt} < now() - interval '10 minutes'
    then 'unknown'
  when ${calls.kind} = 'browser_test'
  and ${calls.testExpiresAt} < now() and ${calls.status} not in ('completed','failed','cancelled')
  then case when ${calls.status} = 'ending' then 'Result unavailable' else 'Expired' end
  else ${calls.status} end`;

const related = {
  leadId: leads.id, lead: sql<string>`concat_ws(' ', ${leads.firstName}, ${leads.lastName})`,
  campaignId: campaigns.id, campaign: campaigns.name,
};
const relatedLead = and(eq(leads.organizationId, calls.organizationId), eq(leads.id, calls.leadId), sql`${leads.deletedAt} is null`);
const relatedCampaign = and(eq(campaigns.organizationId, calls.organizationId), eq(campaigns.id, calls.campaignId));

export async function callMetadata(organizationId: string, id: string) {
  const [call] = await db.select({ ...related, id: calls.id, kind: calls.kind, status: callStatus,
    name: sql<string | null>`coalesce(${snapshotName}, ${agents.name})`, simulated: simulatedCall,
    outcome: calls.outcome, duration: calls.duration, startedAt: calls.startedAt, direction: calls.direction,
  }).from(calls).leftJoin(leads, relatedLead).leftJoin(campaigns, relatedCampaign)
    .leftJoin(agents, and(eq(agents.organizationId, organizationId), eq(agents.id, calls.agentId)))
    .where(and(eq(calls.id, id), eq(calls.organizationId, organizationId)));
  return call;
}

export async function listCalls(organizationId: string, page: number,
  filters: { q: string; kind: string; status: string; agent: string }, artifacts: boolean) {
  const kind = sql<string>`case when ${calls.kind} = 'browser_test' then 'test'
    when ${calls.kind} = 'phone_test' then 'simulation'
    when ${calls.kind} = 'ivr_test' then 'ivr'
    when ${simulatedCall} then 'sample' else 'production' end`;
  const name = sql<string | null>`coalesce(${snapshotName}, ${agents.name})`;
  return db.select({
    ...related, id: calls.id, name, kind, status: callStatus, duration: calls.duration, outcome: calls.outcome,
    date: sql<Date | null>`coalesce(${calls.startedAt}, ${calls.endedAt})`.mapWith(calls.startedAt),
    recording: artifacts ? sql<boolean>`${calls.recordingObjectKey} is not null` : sql<boolean>`false`,
    transcript: artifacts ? sql<boolean>`${calls.transcript} is not null` : sql<boolean>`false`,
  }).from(calls).leftJoin(agents, and(eq(agents.organizationId, organizationId), eq(agents.id, calls.agentId)))
    .leftJoin(leads, relatedLead).leftJoin(campaigns, relatedCampaign)
    .where(and(eq(calls.organizationId, organizationId),
      filters.agent ? eq(calls.agentId, filters.agent) : undefined,
      filters.kind ? eq(kind, filters.kind) : undefined,
      filters.status ? eq(callStatus, filters.status) : undefined,
      filters.q ? sql`strpos(lower(concat_ws(' ', ${name}, ${calls.outcome}, ${related.lead}, ${campaigns.name})), lower(${filters.q})) > 0` : undefined,
    )).orderBy(sql`coalesce(${calls.startedAt}, ${calls.endedAt}, ((${calls.testExpiresAt} at time zone 'UTC') - interval '15 minutes') at time zone 'UTC') desc nulls last`,
      sql`${calls.id} desc nulls last`).limit(pageSize + 1).offset((page - 1) * pageSize);
}

export async function readCallArtifacts(organizationId: string, id: string) {
  const [call] = await db.select({
    id: calls.id, duration: calls.duration, status: callStatus, outcome: calls.outcome,
    name: snapshotName, startedAt: calls.startedAt,
    legacyCues: sql<unknown>`${calls.extractedData}->'legacyCuesV1'`,
    recordingFailed: sql<boolean>`coalesce(${calls.extractedData}->>'recordingFailed', '') = 'true'`,
    sharing: sql<boolean>`coalesce(${calls.shareExpiresAt} > now(), false)`,
    justEnded: sql<boolean>`${calls.endedAt} > now() - interval '1 minute'`,
    model: sql<string | null>`${calls.testConfiguration}->'llm'->>'model'`,
    provider: sql<string | null>`${calls.testConfiguration}->'tts'->>'provider'`,
    transcript: calls.transcript, recordingObjectKey: calls.recordingObjectKey,
    captureRequested, transcriptRequested,
  }).from(calls).where(and(eq(calls.id, id), eq(calls.organizationId, organizationId), eq(calls.kind, "browser_test")));
  return call;
}
