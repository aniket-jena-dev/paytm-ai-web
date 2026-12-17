import { getWorkspaceAccess } from "@/lib/authorization";
import { hasWorkspacePermission } from "@/lib/workspace-permissions";
import { manageInbox, managePush } from "@/features/notifications/server";
import { inboxCommand, pushCommand, vapid } from "@/features/notifications/transport";
import { problem, readJson, sameOrigin } from "@/features/voice/server";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return problem("Invalid request origin.", 403);
  const access = await getWorkspaceAccess();
  if (!access?.active || !hasWorkspacePermission(access.active.role, "workspace:view")) {
    return problem("Select a workspace to manage notifications.", 403);
  }
  const body = await readJson(request, 4096);
  const inbox = inboxCommand.safeParse(body);
  const respond = (value: object) => Response.json(value, { headers: { "Cache-Control": "no-store" } });
  try {
    if (inbox.success) {
      if (inbox.data.organizationId !== access.active.id) return problem("The active workspace changed.", 403);
      return respond(await manageInbox(access.user.id, inbox.data));
    }
    const input = pushCommand.safeParse(body);
    if (!input.success) return problem("Invalid notification request.", 400);
    if (input.data.organizationId !== access.active.id) return problem("The active workspace changed.", 403);
    const config = vapid();
    if (!config) return problem("Push notifications are unavailable.", 503);
    return respond(await managePush(access.user.id, access.sessionId, input.data, config));
  } catch {
    return problem("Could not access notifications. Try again later.", 503);
  }
}
