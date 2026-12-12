import { z } from "zod";
import { getAuthorizedWorkspace } from "@/lib/authorization";
import { changeRecordingLink } from "@/features/voice/recording-access";
import { problem, sameOrigin } from "@/features/voice/server";

async function manage(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(request)) return problem("Invalid origin.", 403);
  const access = await getAuthorizedWorkspace("calls:share");
  if (!access) return problem("Recording sharing is unavailable for this workspace or role.", 403);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return problem("Recording unavailable.", 404);
  const result = await changeRecordingLink(access.organizationId, access.user.id, id, request.method === "DELETE");
  if (!result) return problem("Recording unavailable.", 404);
  return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
}

export { manage as POST, manage as DELETE };
