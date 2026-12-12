import { z } from "zod";
import { findRecording } from "@/features/voice/recording-access";
import { streamRecording } from "@/features/voice/recording-stream";
import { problem } from "@/features/voice/server";
import { getAuthorizedWorkspace } from "@/lib/authorization";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const access = await getAuthorizedWorkspace("calls:artifacts");
  if (!access || !z.uuid().safeParse(id).success) return problem("Recording not found.", 404);
  if (!await findRecording(access.organizationId, id)) return problem("Recording not found.", 404);
  return streamRecording(request, id);
}
