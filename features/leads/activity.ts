import "server-only";
import { and, asc, desc, eq, gt, sql } from "drizzle-orm";
import { db } from "@/db";
import { agents, calls, campaigns, conversions, doNotCall, leadActivities, member, user } from "@/db/schema";
import { browserRecordingKey, callTranscript } from "@/features/voice/contract";
import { simulatedCall } from "@/features/voice/call-records";

export function workspaceOwners(organizationId: string) {
  return db.select({ id: user.id, name: user.name }).from(member)
    .innerJoin(user, eq(member.userId, user.id)).where(eq(member.organizationId, organizationId)).orderBy(asc(user.name));
}

export async function leadHistory(organizationId: string, lead: { id: string; createdAt: Date; phone: string | null; source: string | null },
  artifacts: boolean) {
  const [history, phoneCalls, milestones, blocks] = await Promise.all([
    db.select({ id: leadActivities.id, date: leadActivities.createdAt, kind: leadActivities.kind,
      detail: leadActivities.detail, actor: user.name }).from(leadActivities)
      .leftJoin(member, and(eq(member.organizationId, organizationId), eq(member.userId, leadActivities.actorId)))
      .leftJoin(user, eq(user.id, member.userId))
      .where(and(eq(leadActivities.organizationId, organizationId), eq(leadActivities.leadId, lead.id))).orderBy(desc(leadActivities.createdAt)),
    db.select({ id: calls.id, agent: agents.name, campaign: campaigns.name, started: calls.startedAt, ended: calls.endedAt,
      type: calls.kind, simulated: simulatedCall, duration: calls.duration, outcome: calls.outcome, direction: calls.direction, status: calls.status,
      ...(artifacts ? { summary: calls.summary, transcript: calls.transcript, key: calls.recordingObjectKey,
        sharing: gt(calls.shareExpiresAt, sql`now()`).as("sharing") } : {}),
    }).from(calls).leftJoin(agents, and(eq(agents.organizationId, organizationId), eq(agents.id, calls.agentId)))
      .leftJoin(campaigns, and(eq(campaigns.organizationId, organizationId), eq(campaigns.id, calls.campaignId)))
      .where(and(eq(calls.organizationId, organizationId), eq(calls.leadId, lead.id))),
    db.select({ id: conversions.id, date: conversions.createdAt, type: conversions.type, status: conversions.verificationStatus })
      .from(conversions).where(and(eq(conversions.organizationId, organizationId), eq(conversions.leadId, lead.id))),
    lead.phone ? db.select({ id: doNotCall.id, date: doNotCall.createdAt }).from(doNotCall)
      .where(and(eq(doNotCall.organizationId, organizationId), eq(doNotCall.phone, lead.phone))) : [],
  ]);
  return [
    { id: lead.id, date: lead.createdAt, kind: "created", detail: lead.source || "Source not recorded" },
    ...history,
    ...blocks.map(row => ({ ...row, kind: "suppressed", detail: "This number is on the workspace Do Not Call list." })),
    ...milestones.map(row => ({ ...row, kind: "conversion", detail: row.type.replaceAll("_", " ") + " · " + row.status })),
    ...phoneCalls.map(({ transcript, key, ...call }) => ({
      id: call.id, date: call.started ?? call.ended, kind: "call", detail: call.outcome,
      call: { ...call, recorded: key === browserRecordingKey(call.id), turns: callTranscript.safeParse(transcript).data },
    })),
  ].sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0));
}
