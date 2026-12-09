import { applyCampaignCommand, CampaignError } from "@/features/campaigns/controls";
import { campaignCommand, campaignDraft } from "@/features/campaigns/contract";
import { createCampaignDraft } from "@/features/campaigns/data";
import { problem, readJson, sameOrigin } from "@/features/voice/server";
import { getAuthorizedWorkspace } from "@/lib/authorization";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return problem("Invalid request origin.", 403);
  const access = await getAuthorizedWorkspace("campaigns:manage");
  if (!access) return problem("Campaign management permission is required.", 403);

  const input = campaignDraft.safeParse(await readJson(request, 8 * 1024));
  if (!input.success) return problem("Check the campaign name, product, and published agent revision.", 400);

  const result = await createCampaignDraft(access.organizationId, access.user.id, input.data);
  if (result.status === "forbidden") return problem("Campaign management permission is required.", 403);
  if (result.status === "unknown_revision") return problem("Choose a published agent revision from this workspace.", 404);
  return Response.json({ id: result.id }, { status: 201 });
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return problem("Invalid request origin.", 403);
  const access = await getAuthorizedWorkspace("campaigns:manage");
  if (!access) return problem("Campaign management permission is required.", 403);
  const input = campaignCommand.safeParse(await readJson(request, 8 * 1024));
  if (!input.success) return problem(input.error.issues[0].message, 422);
  try {
    return Response.json(await applyCampaignCommand(access.organizationId, access.user.id, input.data));
  } catch (error) {
    if (error instanceof CampaignError) return problem(error.message, error.status);
    return problem("Campaign update failed. Refresh before trying again.", 503);
  }
}
