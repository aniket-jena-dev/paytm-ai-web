import "server-only";
import { and, desc, eq, gte, lt, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { communicationConsents as consent, leads } from "@/db/schema";
import type { AudienceFilters, voiceLabels } from "./filters";

export type VoiceEligibility = keyof typeof voiceLabels;

export function voiceEligibility(organizationId: string) {
  const latest = db.select({ granted: sql<boolean>`
    ${consent.purpose} = 'campaign_outreach' and ${consent.status} = 'granted'
    and ${consent.grantedAt} <= now() and ${consent.revokedAt} is null` })
    .from(consent).where(and(eq(consent.organizationId, organizationId), eq(consent.leadId, leads.id),
      eq(consent.channel, "voice"), sql`${consent.purpose} in ('campaign_outreach', 'all')`))
    .orderBy(sql`greatest(${consent.grantedAt}, ${consent.revokedAt}) desc nulls last`,
      sql`(${consent.revokedAt} is not null or ${consent.status} <> 'granted') desc`, desc(consent.id)).limit(1);
  return sql<VoiceEligibility>`case when ${leads.status} = 'opted_out' then 'opted_out'
    when not coalesce(${leads.phone} ~ '^[+][1-9][0-9]{7,14}$', false) then 'missing_phone'
    when coalesce((${latest}), false) then 'eligible' else 'no_voice_consent' end`;
}

export function leadScope(organizationId: string, filters: AudienceFilters) {
  // strpos treats %, _ and backslashes in a search as ordinary characters.
  const digits = filters.q && /^[+\d\s()-]+$/.test(filters.q) ? filters.q.replace(/\D/g, "") : "";
  return and(eq(leads.organizationId, organizationId), isNull(leads.deletedAt),
    filters.stage ? eq(leads.status, filters.stage) : undefined,
    filters.product ? eq(leads.productInterest, filters.product) : undefined,
    filters.source ? eq(leads.acquisitionSource, filters.source) : undefined,
    filters.campaign ? eq(leads.campaignId, filters.campaign) : undefined,
    filters.from ? gte(leads.createdAt, new Date(filters.from + "T00:00:00+05:30")) : undefined,
    filters.to ? lt(leads.createdAt, new Date(Date.parse(filters.to + "T00:00:00+05:30") + 86_400_000)) : undefined,
    filters.batch ? sql`${leads.metadata}->'contactImport'->>'batchId' = ${filters.batch}` : undefined,
    filters.voice ? sql`${voiceEligibility(organizationId)} = ${filters.voice}` : undefined,
    filters.q ? or(sql`strpos(lower(concat_ws(' ', ${leads.firstName}, ${leads.lastName}, ${leads.email}, ${leads.phone})), lower(${filters.q})) > 0`,
      digits.length >= 3 ? sql`strpos(regexp_replace(${leads.phone}, '[^0-9]', '', 'g'), ${digits}) > 0` : undefined) : undefined);
}
