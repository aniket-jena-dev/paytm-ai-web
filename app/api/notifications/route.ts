import { getWorkspaceAccess } from "@/lib/authorization";
import { hasWorkspacePermission } from "@/lib/workspace-permissions";
import { managePush } from "@/features/notifications/server";
import { pushCommand, vapid } from "@/features/notifications/transport";
import { problem, readJson, sameOrigin } from "@/features/voice/server";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return problem("Invalid request origin.", 403);
  const access = await getWorkspaceAccess();
  if (!access?.active || !hasWorkspacePermission(access.active.role, "workspace:view")) {
    return problem("Select a workspace to manage notifications.", 403);
  }
  const input = pushCommand.safeParse(await readJson(request, 4096));
  if (!input.success) return problem("Invalid browser subscription or alert selection.", 400);
  if (input.data.organizationId !== access.active.id) return problem("The active workspace changed.", 403);
  const config = vapid();
  if (!config) return problem("Push notifications are unavailable.", 503);
  try {
    const result = await managePush(access.user.id, access.sessionId, input.data, config);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return problem("Could not access notification settings. Try again later.", 503);
  }
}
