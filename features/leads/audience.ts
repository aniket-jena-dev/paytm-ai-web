import "server-only";
import { and, desc, eq, gte, lt, isNull, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { communicationConsents as consent, doNotCall, leads } from "@/db/schema";
import type { AudienceFilters, voiceLabels } from "./filters";

export type VoiceEligibility = keyof typeof voiceLabels;

export function voiceEligibility(organizationId: string) {
  const latest = db.select({
    blocked: sql<boolean>`${consent.status} in ('revoked', 'denied', 'opted_out') or ${consent.revokedAt} <= now()`,
  }).from(consent).where(and(eq(consent.organizationId, organizationId), eq(consent.leadId, leads.id),
    eq(consent.channel, "voice"), sql`${consent.purpose} in ('campaign_outreach', 'all')`,
    sql`coalesce(${consent.grantedAt}, ${consent.revokedAt}, now()) <= now()`))
    .orderBy(sql`greatest(${consent.grantedAt}, ${consent.revokedAt}) desc nulls last`,
      sql`(${consent.revokedAt} is not null or ${consent.status} <> 'granted') desc`, desc(consent.id)).limit(1);
  const suppressed = db.select({ id: doNotCall.id }).from(doNotCall)
    .where(and(eq(doNotCall.organizationId, organizationId), eq(doNotCall.phone, leads.phone)));
  const legacy = alias(leads, "opted_out_leads");
  const optedOut = db.select({ id: legacy.id }).from(legacy)
    .where(and(eq(legacy.organizationId, organizationId), eq(legacy.phone, leads.phone), eq(legacy.status, "opted_out")));
  return sql<VoiceEligibility>`case
    when ${leads.status} = 'opted_out' or exists (${suppressed}) or exists (${optedOut})
      or coalesce((${latest}), false) then 'opted_out'
    when not coalesce(${leads.phone} ~ '^[+][1-9][0-9]{7,14}$', false) then 'missing_phone'
    else 'eligible' end`;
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
