import { z } from "zod";

export const campaignProducts = ["demat", "digital_gold", "digital_silver", "stocks", "mutual_funds"] as const;

export const campaignDraft = z.strictObject({
  name: z.string().trim().min(1, "Enter a campaign name.").max(100),
  description: z.string().trim().max(1000).nullable().optional(),
  product: z.enum(campaignProducts).nullable(),
  restrictToImports: z.boolean(),
  agentRevisionId: z.uuid(),
});

export type CampaignDraft = z.infer<typeof campaignDraft>;
