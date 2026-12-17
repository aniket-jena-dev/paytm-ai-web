import { z } from "zod";

const filterText = (limit: number) => z.string().trim().min(1).max(limit).refine(value => !value.includes("\0")).optional();
const filterFields = z.strictObject({
  q: filterText(160),
  stage: filterText(120),
  product: filterText(120),
  source: filterText(120),
  voice: z.enum(["eligible", "no_voice_consent", "missing_phone", "opted_out"]).optional(),
  batch: z.uuid().optional(),
  campaign: z.uuid().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});
export const audienceFilters = filterFields.refine((value) => !value.from || !value.to || value.from <= value.to,
  "The start date must be on or before the end date.");
export type AudienceFilters = z.infer<typeof audienceFilters>;
export type QueryParams = Record<string, string | string[] | undefined>;

export function leadSearchPattern(query: string) {
  const digits = /^[+\d\s()-]+$/.test(query) ? query.replace(/\D/g, "") : "";
  const term = digits || query.replace(/\s+/g, " ");
  return "%" + term.replace(/[\\%_]/g, "\\$&") + "%";
}

export const voiceLabels = {
  eligible: "Ready for dry run",
  missing_phone: "No valid phone number",
  no_voice_consent: "Consent missing under previous rules",
  opted_out: "Do not call",
};

export function readAudienceFilters(params: QueryParams): AudienceFilters {
  const submitted = Object.fromEntries(Object.keys(filterFields.shape)
    .filter((key) => {
      const value = params[key];
      return value !== undefined && (typeof value !== "string" || value.trim() !== "");
    })
    .map((key) => [key, params[key]]));
  return audienceFilters.parse(submitted);
}

export function filterQuery(filters: AudienceFilters, page = 1) {
  const query = new URLSearchParams(filters);
  if (page > 1) query.set("page", String(page));
  return query.toString();
}
