import { audienceFilters } from "../leads/filters";
import { z } from "zod";

export const campaignProducts = ["demat", "digital_gold", "digital_silver", "stocks", "mutual_funds"] as const;

export const campaignDraft = z.strictObject({
  requestId: z.uuid().toLowerCase(),
  name: z.string().trim().min(1, "Enter a campaign name.").max(100),
  description: z.string().trim().max(1000).nullable().optional(),
  product: z.enum(campaignProducts).nullable(),
  restrictToImports: z.boolean(),
  audienceFilters: audienceFilters.optional(),
  agentRevisionId: z.uuid().toLowerCase(),
}).refine(draft => ![draft.name, draft.description, ...Object.values(draft.audienceFilters ?? {})]
  .some(value => value?.includes("\0")), "Remove invalid characters from the campaign or its filters.");

export type CampaignDraft = z.infer<typeof campaignDraft>;

const base = { id: z.uuid(), version: z.number().int().nonnegative() };
export const campaignCommand = z.discriminatedUnion("action", [
  z.strictObject({ ...base, action: z.literal("simulate"), leadId: z.uuid(), outcome: z.enum(["answered", "busy", "no_answer"]) }),
  z.strictObject({ ...base, action: z.literal("schedule"), startsAt: z.iso.datetime().nullable(), endsAt: z.iso.datetime().nullable() }),
  z.strictObject({ ...base, action: z.enum(["start", "pause", "resume", "advance"]) }),
]).refine((command) => command.action !== "schedule" || !command.startsAt || !command.endsAt ||
  Date.parse(command.startsAt) < Date.parse(command.endsAt), "The end must be later than the start.");
export type CampaignCommand = z.infer<typeof campaignCommand>;
export const previewBatchSize = 25;
