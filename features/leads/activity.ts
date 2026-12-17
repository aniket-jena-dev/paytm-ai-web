import "server-only";
import { and, asc, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { agents, calls, campaigns, conversions, doNotCall, leadActivities, member, user } from "@/db/schema";
import { browserRecordingKey, callTranscript } from "@/features/voice/contract";
import { simulatedCall } from "@/features/voice/call-records";

export async function workspaceOwners(organizationId: string, assignedUserId?: string | null) {
  if (assignedUserId === null) return [];
  return db.select({ id: user.id, name: user.name }).from(member)
    .innerJoin(user, eq(member.userId, user.id)).where(and(eq(member.organizationId, organizationId),
      assignedUserId === undefined ? undefined : eq(member.userId, assignedUserId))).orderBy(asc(user.name), asc(user.id));
}

export async function leadHistory(organizationId: string, lead: { id: string; createdAt: Date; phone: string | null; source: string | null },
  artifacts: boolean, activity = "all", page = 1) {
  const filter = ["call", "created", "owner", "note", "stage", "suppressed"].includes(activity) ? activity : "all";
  // Page references before reading summaries, notes and transcripts.
  const refs = await db.execute<{ id: string; source: string }>(sql`
    select id, source from (
      select id, 'activity' as source, kind, created_at as at_time from ${leadActivities}
        where organization_id = ${organizationId} and lead_id = ${lead.id}
      union all select id, 'call', 'call', coalesce(started_at, ended_at) from ${calls}
        where organization_id = ${organizationId} and lead_id = ${lead.id}
      union all select id, 'conversion', 'conversion', created_at from ${conversions}
        where organization_id = ${organizationId} and lead_id = ${lead.id}
      union all select id, 'block', 'suppressed', created_at from ${doNotCall}
        where organization_id = ${organizationId} and phone = ${lead.phone}
      union all select ${lead.id}::uuid, 'lead', 'created', ${lead.createdAt.toISOString()}::timestamptz
    ) as events where ${filter} = 'all' or kind = ${filter}
    order by at_time desc nulls last, id desc, source limit 21 offset ${(page - 1) * 20}`);
  const ids = (source: string) => refs.rows.filter(row => row.source === source).map(row => row.id);
  const [history, phoneCalls, milestones, blocks] = await Promise.all([
    ids("activity").length ? db.select({ id: leadActivities.id, date: leadActivities.createdAt, kind: leadActivities.kind,
      detail: leadActivities.detail, actor: user.name }).from(leadActivities)
      .leftJoin(member, and(eq(member.organizationId, organizationId), eq(member.userId, leadActivities.actorId)))
      .leftJoin(user, eq(user.id, member.userId))
      .where(and(eq(leadActivities.organizationId, organizationId), eq(leadActivities.leadId, lead.id), inArray(leadActivities.id, ids("activity")))).orderBy(desc(leadActivities.createdAt)) : [],
    ids("call").length ? db.select({ id: calls.id, agent: agents.name, campaign: campaigns.name, started: calls.startedAt, ended: calls.endedAt,
      type: calls.kind, simulated: simulatedCall, duration: calls.duration, outcome: calls.outcome, direction: calls.direction, status: calls.status,
      ...(artifacts ? { summary: calls.summary, transcript: calls.transcript, key: calls.recordingObjectKey,
        sharing: gt(calls.shareExpiresAt, sql`now()`).as("sharing") } : {}),
    }).from(calls).leftJoin(agents, and(eq(agents.organizationId, organizationId), eq(agents.id, calls.agentId)))
      .leftJoin(campaigns, and(eq(campaigns.organizationId, organizationId), eq(campaigns.id, calls.campaignId)))
      .where(and(eq(calls.organizationId, organizationId), eq(calls.leadId, lead.id), inArray(calls.id, ids("call")))) : [],
    ids("conversion").length ? db.select({ id: conversions.id, date: conversions.createdAt, type: conversions.type, status: conversions.verificationStatus })
      .from(conversions).where(and(eq(conversions.organizationId, organizationId), eq(conversions.leadId, lead.id), inArray(conversions.id, ids("conversion")))) : [],
    lead.phone && ids("block").length ? db.select({ id: doNotCall.id, date: doNotCall.createdAt }).from(doNotCall)
      .where(and(eq(doNotCall.organizationId, organizationId), eq(doNotCall.phone, lead.phone))) : [],
  ]);
  return [
    ...(ids("lead").length ? [{ id: lead.id, date: lead.createdAt, kind: "created", detail: lead.source || "Source not recorded" }] : []),
    ...history,
    ...blocks.map(row => ({ ...row, kind: "suppressed", detail: "This number is on the workspace Do Not Call list." })),
    ...milestones.map(row => ({ ...row, kind: "conversion", detail: row.type.replaceAll("_", " ") + " · " + row.status })),
    ...phoneCalls.map(({ transcript, key, ...call }) => ({
      id: call.id, date: call.started ?? call.ended, kind: "call", detail: call.outcome,
      call: { ...call, recorded: key === browserRecordingKey(call.id), turns: callTranscript.safeParse(transcript).data },
    })),
  ].sort((a, b) => refs.rows.findIndex(r => r.id === a.id) - refs.rows.findIndex(r => r.id === b.id));
}
