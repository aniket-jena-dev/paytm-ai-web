"use server";

import { and, eq, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { calls, campaigns, leads, member, organization } from "@/db/schema";
import { voiceEligibility } from "@/features/leads/audience";
import { notifyWorkspace } from "@/features/notifications/server";
import { getAuthorizedWorkspace } from "@/lib/authorization";
import { hasWorkspacePermission } from "@/lib/workspace-permissions";
import { dialOnce, twilioConfig } from "./twilio";

export async function testPersonalNumber(campaignId: string, confirm: boolean) {
  const config = twilioConfig();
  const access = await getAuthorizedWorkspace("voice:manage");
  if (!config || !access || confirm !== true || config.TWILIO_TEST_OPERATOR_ID !== access.user.id ||
    config.TWILIO_TEST_CAMPAIGN_ID !== campaignId) return "Personal test calling is disabled.";
  const { organizationId, user } = access;
  const scope = and(eq(calls.organizationId, organizationId), eq(calls.campaignId, campaignId));
  // Commit one reservation before any network I/O. A lost response never causes another dial.
  const reservation = await db.transaction(async tx => {
    await tx.select({ id: organization.id }).from(organization).where(eq(organization.id, organizationId)).for("update");
    const [previous] = await tx.select({ id: calls.id }).from(calls).where(and(scope, eq(calls.kind, "ivr_test")));
    if (previous) return;
    const [sample] = await tx.select({ leadId: leads.id, agentId: calls.agentId, revision: campaigns.agentRevisionId })
      .from(calls).innerJoin(leads, and(eq(leads.organizationId, organizationId), eq(leads.id, calls.leadId)))
      .innerJoin(campaigns, and(eq(campaigns.id, campaignId), eq(campaigns.organizationId, organizationId)))
      .where(and(scope, eq(calls.kind, "phone_test"), eq(leads.phone, config.TWILIO_TEST_TO),
        eq(campaigns.status, "preview_completed"),
        sql`(${campaigns.startsAt} is null or ${campaigns.startsAt} <= clock_timestamp())
          and (${campaigns.endsAt} is null or ${campaigns.endsAt} > clock_timestamp())`,
        isNull(leads.deletedAt), eq(voiceEligibility(organizationId), "eligible"))).limit(1);
    if (!sample?.revision) return;
    const [row] = await tx.insert(calls).values({ organizationId, campaignId, leadId: sample.leadId, agentId: sample.agentId,
      kind: "ivr_test", direction: "outbound", status: "connecting", startedAt: new Date(), outcome: "Personal IVR test requested",
      extractedData: { agentRevisionId: sample.revision, operatorId: user.id, personalTestConsentAt: new Date().toISOString() } })
      .returning({ id: calls.id });
    return { id: row.id, leadId: sample.leadId, revision: sample.revision };
  });
  if (!reservation) return "Check the time window, completed dry run and contact simulation. Only one test is allowed per campaign.";

  const row = and(scope, eq(calls.id, reservation.id), eq(calls.status, "connecting"));
  const [eligible] = await db.select({ role: member.role }).from(leads)
    .innerJoin(member, and(eq(member.organizationId, organizationId), eq(member.userId, user.id)))
    .innerJoin(campaigns, and(eq(campaigns.id, campaignId), eq(campaigns.organizationId, organizationId),
      eq(campaigns.agentRevisionId, reservation.revision), eq(campaigns.status, "preview_completed"),
      sql`(${campaigns.startsAt} is null or ${campaigns.startsAt} <= now()) and (${campaigns.endsAt} is null or ${campaigns.endsAt} > now())`))
    .where(and(eq(leads.id, reservation.leadId), eq(leads.organizationId, organizationId), isNull(leads.deletedAt),
      eq(leads.phone, config.TWILIO_TEST_TO), eq(voiceEligibility(organizationId), "eligible")));
  if (!hasWorkspacePermission(eligible?.role, "voice:manage")) {
    const [cancelled] = await db.update(calls).set({ status: "cancelled", outcome: "Test no longer eligible", endedAt: new Date() })
      .where(row).returning({ id: calls.id });
    if (cancelled) notifyWorkspace(organizationId, { category: "calls", id: cancelled.id, kind: "ivr", result: "cancelled" });
    return "Test blocked by current permissions, exclusions or time window.";
  }
  try {
    const sid = await dialOnce(config, reservation.id);
    const [updated] = await db.update(calls).set(sid ? { externalCallId: sid } :
      { status: "failed", outcome: "Twilio rejected the request", endedAt: new Date() }).where(row).returning({ id: calls.id });
    if (updated && !sid) notifyWorkspace(organizationId, { category: "calls", id: updated.id, kind: "ivr", result: "failed" });
    return sid ? "Test submitted. Check Calls for the final result." : "Twilio rejected the test.";
  } catch {
    await db.update(calls).set({ status: "unknown", outcome: "Dispatch unconfirmed. Verify in Twilio." }).where(row);
    return "Dispatch unconfirmed. No retry will be made.";
  } finally { revalidatePath("/calls"); revalidatePath("/campaigns/" + campaignId); }
}
