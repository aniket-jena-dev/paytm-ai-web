import "server-only";

import { isDeepStrictEqual } from "node:util";
import { creationId } from "@/lib/creation-id";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { agentRevisions, agents, campaigns, leads, member, organization } from "@/db/schema";
import { canAccess, readPolicy } from "@/lib/workspace-policy";
import type { CampaignDraft } from "./contract";

import { leadScope, voiceEligibility } from "@/features/leads/audience";
import type { AudienceFilters } from "@/features/leads/filters";
const importSource = "file_import";

export function listCampaigns(organizationId: string, q = "", page = 1) {
  return db.select({
    id: campaigns.id, name: campaigns.name, status: campaigns.status, product: campaigns.product, createdAt: campaigns.createdAt, startsAt: campaigns.startsAt, endsAt: campaigns.endsAt,
  }).from(campaigns).where(and(eq(campaigns.organizationId, organizationId),
      q ? sql`strpos(lower(${campaigns.name}),lower(${q})) > 0` : undefined))
    .orderBy(desc(campaigns.createdAt), desc(campaigns.id)).limit(26).offset((page - 1) * 25);
}

export function listPublishedAgents(organizationId: string) {
  return db.select({
    id: agentRevisions.id, version: agentRevisions.version, name: sql<string>`coalesce(${agentRevisions.configuration}->>'name', ${agents.name})`,
  }).from(agentRevisions).innerJoin(agents, and(
    eq(agentRevisions.organizationId, agents.organizationId), eq(agentRevisions.agentId, agents.id),
  )).where(eq(agentRevisions.organizationId, organizationId))
    .orderBy(agents.name, agentRevisions.agentId, desc(agentRevisions.version));
}

export async function getCampaign(organizationId: string, id: string) {
  const [campaign] = await db.select({
    id: campaigns.id, name: campaigns.name, description: campaigns.description, status: campaigns.status,
    product: campaigns.product, restrictToImports: campaigns.restrictToImports,
    startsAt: campaigns.startsAt, endsAt: campaigns.endsAt, controlVersion: campaigns.controlVersion,
    audienceFilters: campaigns.audienceFilters, agentRevisionId: campaigns.agentRevisionId,
    revisionVersion: agentRevisions.version, agentName: sql<string | null>`coalesce(${agentRevisions.configuration}->>'name', ${agents.name})`,
  }).from(campaigns).leftJoin(agentRevisions, and(
    eq(campaigns.organizationId, agentRevisions.organizationId), eq(campaigns.agentRevisionId, agentRevisions.id),
  )).leftJoin(agents, and(eq(campaigns.organizationId, agents.organizationId), eq(campaigns.agentId, agents.id)))
    .where(and(eq(campaigns.organizationId, organizationId), eq(campaigns.id, id)));
  return campaign;
}

export async function createCampaignDraft(organizationId: string, userId: string, input: CampaignDraft) {
  return db.transaction(async (tx) => {
    const [locked] = await tx.select({ metadata: organization.metadata }).from(organization)
      .where(eq(organization.id, organizationId)).for("update");
    const [actor] = await tx.select({ role: member.role }).from(member)
      .where(and(eq(member.organizationId, organizationId), eq(member.userId, userId)));
    if (!actor || !locked || !canAccess(actor.role, "campaigns:manage", readPolicy(locked.metadata))) return { status: "forbidden" } as const;

    const id = creationId(organizationId, userId, input.requestId);
    const [revision] = await tx.select({ id: agentRevisions.id, agentId: agentRevisions.agentId })
      .from(agentRevisions).where(and(
        eq(agentRevisions.organizationId, organizationId), eq(agentRevisions.id, input.agentRevisionId),
      ));
    if (!revision) return { status: "unknown_revision" } as const;

    const fields = {
      name: input.name, description: input.description || null, product: input.product,
      restrictToImports: input.restrictToImports, audienceFilters: input.audienceFilters ?? null,
      agentRevisionId: revision.id,
    };
    const [draft] = await tx.insert(campaigns).values({
      id, organizationId, status: "draft", agentId: revision.agentId, ...fields,
    }).onConflictDoNothing({ target: campaigns.id }).returning({ id: campaigns.id });
    if (draft) return { status: "created", id } as const;

    // A retry can return a previous result only if all submitted fields agree.
    // JSONB can reorder filter keys, so comparing serialized strings is unsafe.
    const [saved] = await tx.select({
      name: campaigns.name, description: campaigns.description, product: campaigns.product,
      restrictToImports: campaigns.restrictToImports, audienceFilters: campaigns.audienceFilters,
      agentRevisionId: campaigns.agentRevisionId,
    }).from(campaigns).where(and(eq(campaigns.organizationId, organizationId), eq(campaigns.id, id)));
    if (!isDeepStrictEqual(saved, fields)) return { status: "conflict" } as const;
    return { status: "created", id } as const;
  });
}

type CampaignAudience = { product: string | null; restrictToImports: boolean; audienceFilters?: AudienceFilters | null };

export function campaignScope(organizationId: string, campaign: CampaignAudience) {
  return and(leadScope(organizationId, campaign.audienceFilters ?? {}),
    campaign.restrictToImports ? eq(leads.acquisitionSource, importSource) : undefined,
    campaign.product ? sql`lower(regexp_replace(btrim(${leads.productInterest}), '[[:space:]_-]+', '_', 'g'))
      = lower(regexp_replace(btrim(${campaign.product}), '[[:space:]_-]+', '_', 'g'))` : undefined);
}

export async function getAudiencePreview(organizationId: string, campaign: CampaignAudience) {
  const audience = db.select({
    id: leads.id, firstName: leads.firstName, lastName: leads.lastName, createdAt: leads.createdAt,
    eligibility: voiceEligibility(organizationId).as("eligibility"),
  }).from(leads).where(campaignScope(organizationId, campaign)).as("audience");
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
