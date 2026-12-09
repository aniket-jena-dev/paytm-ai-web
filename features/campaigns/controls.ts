import "server-only";
import { and, asc, count, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { campaigns, campaignPreviewLeads as recipients, leads, member, organization } from "@/db/schema";
import { voiceEligibility } from "@/features/leads/audience";
import { hasWorkspacePermission } from "@/lib/workspace-permissions";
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
    await tx.select({ id: organization.id }).from(organization).where(eq(organization.id, organizationId)).for("update");
    const [actor] = await tx.select({ role: member.role }).from(member)
      .where(and(eq(member.organizationId, organizationId), eq(member.userId, userId)));
    if (!hasWorkspacePermission(actor?.role, "campaigns:manage")) throw new CampaignError("Campaign management permission is required.", 403);
    const scope = and(eq(campaigns.organizationId, organizationId), eq(campaigns.id, command.id));
    const [campaign] = await tx.select().from(campaigns).where(scope).for("update");
    if (!campaign) throw new CampaignError("Campaign unavailable.", 404);
    if (campaign.controlVersion !== command.version) throw new CampaignError("Campaign changed. The latest controls have been loaded.");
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
        await tx.execute(sql`insert into ${recipients} (organization_id, campaign_id, lead_id) ${selection}`);
        const [first] = await tx.select({ id: recipients.id }).from(recipients).where(queue).limit(1);
        if (!first) throw new CampaignError("No leads match this audience.");
        status = "preview_running";
      } else if (command.action === "resume") {
        if (status !== "preview_paused") throw new CampaignError("Only a paused dry run can be resumed.");
        status = "preview_running";
      } else {
        if (status !== "preview_running") throw new CampaignError("Start or resume the dry run first.");
        if (startsAt && startsAt > now) throw new CampaignError("The time window has not opened.");
        const pending = and(queue, isNull(recipients.result));
        const rows = await tx.select({ id: recipients.id,
          result: sql<string>`case when ${leads.deletedAt} is not null then 'archived' else ${voiceEligibility(organizationId)} end`,
        }).from(recipients).innerJoin(leads, and(eq(leads.organizationId, organizationId), eq(leads.id, recipients.leadId)))
          .where(pending).orderBy(asc(recipients.id)).limit(previewBatchSize + 1);
        const batch = rows.slice(0, previewBatchSize);
        for (const result of new Set(batch.map((row) => row.result))) {
          await tx.update(recipients).set({ result }).where(and(pending,
            inArray(recipients.id, batch.filter((row) => row.result === result).map((row) => row.id))));
        }
        if (rows.length <= previewBatchSize) status = "preview_completed";
      }
    }
    await tx.update(campaigns).set({ status, startsAt, endsAt, controlVersion: command.version + 1, updatedAt: now }).where(scope);
    return { status, version: command.version + 1 };
  });
}

export function listDryRunResults(organizationId: string, campaignId: string) {
  return db.select({ id: leads.id, name: sql<string>`concat_ws(' ', ${leads.firstName}, ${leads.lastName})`,
    archived: leads.deletedAt, result: recipients.result,
  }).from(recipients).innerJoin(leads, and(eq(leads.organizationId, organizationId), eq(leads.id, recipients.leadId)))
    .where(and(eq(recipients.organizationId, organizationId), eq(recipients.campaignId, campaignId)))
    .orderBy(sql`case when ${recipients.result} is null then 2 when ${recipients.result} = 'eligible' then 1 else 0 end`, asc(leads.firstName), asc(leads.id)).limit(50);
}
