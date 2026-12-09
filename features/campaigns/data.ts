import "server-only";

import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { agentRevisions, agents, campaigns, communicationConsents, leads, member, organization } from "@/db/schema";
import { hasWorkspacePermission } from "@/lib/workspace-permissions";
import type { CampaignDraft } from "./contract";

const voiceConsentPurpose = "campaign_outreach";
const importSource = "file_import";

export function listCampaigns(organizationId: string) {
  return db.select({
    id: campaigns.id, name: campaigns.name, status: campaigns.status, product: campaigns.product, createdAt: campaigns.createdAt,
  }).from(campaigns).where(eq(campaigns.organizationId, organizationId))
    .orderBy(desc(campaigns.createdAt), desc(campaigns.id)).limit(100);
}

export function listPublishedAgents(organizationId: string) {
  return db.select({
    id: agentRevisions.id, version: agentRevisions.version, name: agents.name,
  }).from(agentRevisions).innerJoin(agents, and(
    eq(agentRevisions.organizationId, agents.organizationId), eq(agentRevisions.agentId, agents.id),
  )).where(eq(agentRevisions.organizationId, organizationId))
    .orderBy(desc(agentRevisions.createdAt), desc(agentRevisions.id)).limit(100);
}

export async function getCampaign(organizationId: string, id: string) {
  const [campaign] = await db.select({
    id: campaigns.id, name: campaigns.name, description: campaigns.description, status: campaigns.status,
    product: campaigns.product, restrictToImports: campaigns.restrictToImports,
    revisionVersion: agentRevisions.version, agentName: agents.name,
  }).from(campaigns).leftJoin(agentRevisions, and(
    eq(campaigns.organizationId, agentRevisions.organizationId), eq(campaigns.agentRevisionId, agentRevisions.id),
  )).leftJoin(agents, and(eq(campaigns.organizationId, agents.organizationId), eq(campaigns.agentId, agents.id)))
    .where(and(eq(campaigns.organizationId, organizationId), eq(campaigns.id, id)));
  return campaign;
}

export async function createCampaignDraft(organizationId: string, userId: string, input: CampaignDraft) {
  return db.transaction(async (tx) => {
    await tx.select({ id: organization.id }).from(organization)
      .where(eq(organization.id, organizationId)).for("update");
    const [actor] = await tx.select({ role: member.role }).from(member)
      .where(and(eq(member.organizationId, organizationId), eq(member.userId, userId)));
    if (!actor || !hasWorkspacePermission(actor.role, "campaigns:manage")) return { status: "forbidden" } as const;

    const [revision] = await tx.select({ id: agentRevisions.id, agentId: agentRevisions.agentId })
      .from(agentRevisions).where(and(
        eq(agentRevisions.organizationId, organizationId), eq(agentRevisions.id, input.agentRevisionId),
      ));
    if (!revision) return { status: "unknown_revision" } as const;

    const [draft] = await tx.insert(campaigns).values({
      organizationId, name: input.name, description: input.description || null,
      product: input.product, status: "draft", restrictToImports: input.restrictToImports,
      agentId: revision.agentId, agentRevisionId: revision.id,
    }).returning({ id: campaigns.id });
    return { status: "created", id: draft.id } as const;
  });
}

type Eligibility = "eligible" | "missing_phone" | "no_voice_consent";

export async function getAudiencePreview(
  organizationId: string,
  campaign: { product: string | null; restrictToImports: boolean },
) {
  const consent = db.select({
    granted: sql<boolean>`
      ${communicationConsents.purpose} = ${voiceConsentPurpose}
      and ${communicationConsents.status} = 'granted'
      and ${communicationConsents.grantedAt} <= now()
      and ${communicationConsents.revokedAt} is null
    `,
  }).from(communicationConsents).where(and(
    eq(communicationConsents.organizationId, organizationId), eq(communicationConsents.leadId, leads.id),
    eq(communicationConsents.channel, "voice"),
    sql`${communicationConsents.purpose} in (${voiceConsentPurpose}, 'all')`,
  )).orderBy(
    sql`greatest(${communicationConsents.grantedAt}, ${communicationConsents.revokedAt}) desc nulls last`,
    sql`(${communicationConsents.revokedAt} is not null or ${communicationConsents.status} <> 'granted') desc`,
    desc(communicationConsents.id),
  ).limit(1);

  const audience = db.select({
    id: leads.id, firstName: leads.firstName, lastName: leads.lastName, createdAt: leads.createdAt,
    eligibility: sql<Eligibility>`case
      when not coalesce(${leads.phone} ~ '^[+][1-9][0-9]{7,14}$', false) then 'missing_phone'
      when coalesce((${consent}), false) then 'eligible'
      else 'no_voice_consent'
    end`.as("eligibility"),
  }).from(leads).where(and(
    eq(leads.organizationId, organizationId), isNull(leads.deletedAt),
    campaign.restrictToImports ? eq(leads.acquisitionSource, importSource) : undefined,
    campaign.product ? sql`lower(regexp_replace(btrim(${leads.productInterest}), '[[:space:]_-]+', '_', 'g'))
      = lower(regexp_replace(btrim(${campaign.product}), '[[:space:]_-]+', '_', 'g'))` : undefined,
  )).as("audience");

  const results = await db.select({
    id: audience.id, firstName: audience.firstName, lastName: audience.lastName,
    eligibility: audience.eligibility,
    total: sql<number>`count(*) over ()`.mapWith(Number),
    eligible: sql<number>`count(*) filter (where ${audience.eligibility} = 'eligible') over ()`.mapWith(Number),
  }).from(audience).orderBy(desc(audience.createdAt), desc(audience.id)).limit(50);

  return {
    total: results[0]?.total ?? 0,
    eligible: results[0]?.eligible ?? 0,
    rows: results.map(({ id, firstName, lastName, eligibility }) => ({ id, firstName, lastName, eligibility })),
  };
}
