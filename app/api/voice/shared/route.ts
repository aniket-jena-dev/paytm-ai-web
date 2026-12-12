import { resolveRecordingLink } from "@/features/voice/recording-access";
import { streamRecording } from "@/features/voice/recording-stream";
import { problem } from "@/features/voice/server";

export async function GET(request: Request) {
  const token = /^Bearer ([\w-]{43})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  const id = token && await resolveRecordingLink(token);
  if (!id) return problem("Recording link unavailable.", 404);
  return streamRecording(request, id);
}
