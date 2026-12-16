import "server-only";
import { and, asc, count, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { calls, campaigns, campaignPreviewLeads as recipients, leads, member, organization } from "@/db/schema";
import { voiceEligibility } from "@/features/leads/audience";
import { hasWorkspacePermission } from "@/lib/workspace-permissions";
import { canAccess, readPolicy } from "@/lib/workspace-policy";
import { previewBatchSize, type CampaignCommand } from "./contract";
import { campaignScope } from "./data";

export class CampaignError extends Error {
  constructor(message: string, readonly status = 409) { super(message); }
}

export async function dryRunProgress(organizationId: string, campaignId: string) {
  const [progress] = await db.select({
    total: count(), checked: count(recipients.result),
    eligible: sql<number>`count(*) filter (where ${recipients.result} = 'eligible')::int`,
    optedOut: sql<number>`count(*) filter (where ${recipients.result} = 'opted_out')::int`,
    missingPhone: sql<number>`count(*) filter (where ${recipients.result} = 'missing_phone')::int`,
    archived: sql<number>`count(*) filter (where ${recipients.result} = 'archived')::int`,
  }).from(recipients).where(and(eq(recipients.organizationId, organizationId), eq(recipients.campaignId, campaignId)));
  return progress;
}

export async function applyCampaignCommand(organizationId: string, userId: string, command: CampaignCommand) {
  return db.transaction(async (tx) => {
    // Workspace membership changes and imports take the same lock.
    const [locked] = await tx.select({ metadata: organization.metadata }).from(organization).where(eq(organization.id, organizationId)).for("update");
    const [actor] = await tx.select({ role: member.role }).from(member)
      .where(and(eq(member.organizationId, organizationId), eq(member.userId, userId)));
    if (!locked || !canAccess(actor?.role, "campaigns:manage", readPolicy(locked.metadata))) throw new CampaignError("Campaign management permission is required.", 403);
    const scope = and(eq(campaigns.organizationId, organizationId), eq(campaigns.id, command.id));
    const [campaign] = await tx.select().from(campaigns).where(scope).for("update");
    if (!campaign) throw new CampaignError("Campaign unavailable.", 404);
    if (campaign.controlVersion !== command.version) throw new CampaignError("Campaign changed. The latest controls have been loaded.");
    if (command.action === "simulate") {
      if (!hasWorkspacePermission(actor.role, "voice:manage")) throw new CampaignError("Voice management permission is required.", 403);
      const now = new Date();
      if (!["preview_running", "preview_completed"].includes(campaign.status) || !campaign.agentRevisionId || !campaign.agentId ||
        (campaign.startsAt && campaign.startsAt > now) || (campaign.endsAt && campaign.endsAt <= now)) {
        throw new CampaignError("Run a check during an open campaign window first.");
      }
      // The workspace lock serializes retries with pauses, DNC changes and other simulations.
      const [existing] = await tx.select({ id: calls.id, outcome: calls.outcome }).from(calls).where(and(
        eq(calls.organizationId, organizationId), eq(calls.kind, "phone_test"),
        eq(calls.campaignId, campaign.id), eq(calls.leadId, command.leadId)));
      const outcome = "Simulated · " + command.outcome.replace("_", " ");
      if (existing) {
        if (existing.outcome !== outcome) throw new CampaignError("This contact already has a different simulation result.");
        return { ...existing, created: false };
      }
      const [eligible] = await tx.select({ id: leads.id }).from(recipients)
        .innerJoin(leads, and(eq(leads.organizationId, organizationId), eq(leads.id, recipients.leadId)))
        .where(and(eq(recipients.organizationId, organizationId), eq(recipients.campaignId, campaign.id),
          eq(recipients.leadId, command.leadId), eq(recipients.result, "eligible"), isNull(leads.deletedAt),
          eq(voiceEligibility(organizationId), "eligible")));
      if (!eligible) throw new CampaignError("This contact is excluded or has not passed a dry run check.");
      const [result] = await tx.insert(calls).values({
        organizationId, agentId: campaign.agentId, campaignId: campaign.id, leadId: eligible.id,
        direction: "outbound", kind: "phone_test", startedAt: now, endedAt: now,
        status: command.outcome === "answered" ? "completed" : "failed",
        outcome,
        extractedData: { simulated: true, agentRevisionId: campaign.agentRevisionId, operatorId: userId },
      }).returning({ id: calls.id, outcome: calls.outcome });
      return { ...result, created: true };
    }
    if (!["draft", "preview_running", "preview_paused"].includes(campaign.status)) throw new CampaignError("This campaign cannot be changed.");

    const now = new Date();
    const queue = and(eq(recipients.organizationId, organizationId), eq(recipients.campaignId, campaign.id));
    let status = campaign.status;
    let { startsAt, endsAt } = campaign;
    if (command.action === "schedule") {
      startsAt = command.startsAt ? new Date(command.startsAt) : null;
      endsAt = command.endsAt ? new Date(command.endsAt) : null;
      if (endsAt && endsAt <= now) throw new CampaignError("Choose a future end time.", 422);
    } else if (command.action === "pause") {
      if (status !== "preview_running") throw new CampaignError("Only a running dry run can be paused.");
      status = "preview_paused";
    } else {
      if (endsAt && endsAt <= now) throw new CampaignError("The window has ended. Edit its end time to continue.");
      if (command.action === "start") {
        if (status !== "draft" || !campaign.agentRevisionId) throw new CampaignError("Starting requires a draft with a published agent revision.");
        // Pin the matching lead IDs in one statement. Each later batch checks current eligibility.
        const selection = tx.select({
          organizationId: leads.organizationId, campaignId: sql<string>`${campaign.id}::uuid`.as("campaign_id"), leadId: leads.id,
        }).from(leads).where(campaignScope(organizationId, campaign));
        const snapshot = await tx.execute(sql`insert into ${recipients} (organization_id, campaign_id, lead_id) ${selection}`);
        if (!snapshot.rowCount) throw new CampaignError("No leads match this audience.");
        status = "preview_running";
      } else if (command.action === "resume") {
        if (status !== "preview_paused") throw new CampaignError("Only a paused dry run can be resumed.");
        status = "preview_running";
      } else {
        if (status !== "preview_running") throw new CampaignError("Start or resume the dry run first.");
        if (startsAt && startsAt > now) throw new CampaignError("The time window has not opened.");
        // Read one extra ID to detect the final batch. Evaluate eligibility only
        // for the rows being checked, and update all outcomes in one round trip.
        const pending = tx.select({ id: recipients.id }).from(recipients)
          .where(and(queue, isNull(recipients.result))).orderBy(asc(recipients.id)).limit(previewBatchSize + 1);
        const batch = await tx.execute<{ remaining: number }>(sql`
          with pending as (${pending}), checked as (
            update ${recipients}
            set result = case when ${leads.deletedAt} is not null then 'archived' else ${voiceEligibility(organizationId)} end
            from ${leads}
            where ${queue} and ${recipients.result} is null
              and ${leads.organizationId} = ${organizationId} and ${leads.id} = ${recipients.leadId}
              and ${recipients.id} in (select id from pending order by id limit ${previewBatchSize})
            returning ${recipients.id}
          )
          select ((select count(*) from pending) - (select count(*) from checked))::int as remaining
        `);
        if (!batch.rows[0].remaining) status = "preview_completed";
      }
    }
    await tx.update(campaigns).set({ status, startsAt, endsAt, controlVersion: command.version + 1, updatedAt: now }).where(scope);
    return { status, version: command.version + 1 };
  });
}

export function listDryRunResults(organizationId: string, campaignId: string, page = 1, available = false) {
  return db.select({ id: leads.id, name: sql<string>`concat_ws(' ', ${leads.firstName}, ${leads.lastName})`,
    archived: leads.deletedAt, result: recipients.result, simulation: calls.outcome,
  }).from(recipients).innerJoin(leads, and(eq(leads.organizationId, organizationId), eq(leads.id, recipients.leadId)))
    .leftJoin(calls, and(eq(calls.organizationId, organizationId), eq(calls.kind, "phone_test"),
      eq(calls.campaignId, campaignId), eq(calls.leadId, recipients.leadId)))
    .where(and(eq(recipients.organizationId, organizationId), eq(recipients.campaignId, campaignId),
      available ? and(isNull(calls.id), isNull(leads.deletedAt), eq(recipients.result, "eligible"),
        eq(voiceEligibility(organizationId), "eligible")) : undefined))
    .orderBy(sql`case when ${recipients.result} = 'eligible' then 0 when ${recipients.result} is null then 2 else 1 end`, asc(leads.firstName), asc(leads.id)).limit(available ? 50 : 51).offset((page-1)*50);
}
