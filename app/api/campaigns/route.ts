import { applyCampaignCommand, CampaignError } from "@/features/campaigns/controls";
import { campaignCommand, campaignDraft } from "@/features/campaigns/contract";
import { createCampaignDraft } from "@/features/campaigns/data";
import { problem, readJson, sameOrigin } from "@/features/voice/server";
import { getAuthorizedWorkspace } from "@/lib/authorization";
import { notifyWorkspace } from "@/features/notifications/server";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return problem("Invalid request origin.", 403);
  const access = await getAuthorizedWorkspace("campaigns:manage");
  if (!access) return problem("Campaign management permission is required.", 403);

  const input = campaignDraft.safeParse(await readJson(request, 8 * 1024));
  if (!input.success) return problem("Check the campaign name, product, and published agent revision.", 400);

  try {
    const result = await createCampaignDraft(access.organizationId, access.user.id, input.data);
    if (result.status === "forbidden") return problem("Campaign management permission is required.", 403);
    if (result.status === "unknown_revision") return problem("Choose a published agent revision from this workspace.", 404);
    if (result.status === "conflict") return problem("A different campaign was saved with this request. Reload before creating a new draft.", 409);
    return Response.json({ id: result.id }, { status: 201 });
  } catch {
    return problem("Could not confirm the save. Retry the same draft to check its status.", 503);
  }
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return problem("Invalid request origin.", 403);
  const access = await getAuthorizedWorkspace("campaigns:manage");
  if (!access) return problem("Campaign management permission is required.", 403);
  const input = campaignCommand.safeParse(await readJson(request, 8 * 1024));
  if (!input.success) return problem(input.error.issues[0].message, 422);
  try {
    const command = input.data;
    const result = await applyCampaignCommand(access.organizationId, access.user.id, command);
    if ("created" in result) {
      if (result.created && command.action === "simulate") {
        notifyWorkspace(access.organizationId, { category: "calls", id: result.id, kind: "simulation",
          result: command.outcome === "answered" ? "completed" : "failed" });
      }
      return Response.json({ id: result.id, outcome: result.outcome });
    }
    const transition = command.action === "advance" && result.status === "preview_completed" ? "completed"
      : command.action === "start" ? "started" : command.action === "pause" ? "paused"
      : command.action === "resume" ? "resumed" : null;
    if (transition) notifyWorkspace(access.organizationId, { category: "campaigns", id: command.id, result: transition, version: result.version });
    return Response.json(result);
  } catch (error) {
    if (error instanceof CampaignError) return problem(error.message, error.status);
    return problem("Campaign update failed. Refresh before trying again.", 503);
  }
}
