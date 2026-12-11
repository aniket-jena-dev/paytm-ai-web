import { z } from "zod";
import { readCallArtifacts } from "@/features/voice/call-records";
import { browserRecordingKey } from "@/features/voice/contract";
import { problem, voiceService } from "@/features/voice/server";
import { getAuthorizedWorkspace } from "@/lib/authorization";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const access = await getAuthorizedWorkspace("calls:artifacts");
  if (!access || !z.uuid().safeParse(id).success) return problem("Recording not found.", 404);
  const call = await readCallArtifacts(access.organizationId, id);
  if (!call || call.recordingObjectKey !== browserRecordingKey(id)) return problem("Recording not found.", 404);
  const service = voiceService();
  if (!service) return problem("Recording service is unavailable.", 503);

  const headers = new Headers({ authorization: "Bearer " + service.token });
  const range = request.headers.get("range");
  if (range) headers.set("range", range);
  try {
    const upstream = await fetch(new URL("/v1/test-recordings/" + id, service.url), {
      headers, redirect: "error", cache: "no-store", signal: AbortSignal.any([request.signal, AbortSignal.timeout(45_000)]),
    });
    if (!upstream.ok || upstream.headers.get("content-type") !== "audio/wav") {
      await upstream.body?.cancel();
      if (upstream.status === 404) return problem("Recording not found.", 404);
      if (upstream.status === 416) return problem("Requested audio range is unavailable.", 416);
      return problem("Recording is temporarily unavailable.", 502);
    }
    const responseHeaders = new Headers({
      "cache-control": "private, no-store",
      "content-type": "audio/wav",
      "x-content-type-options": "nosniff",
    });
    for (const header of ["content-length", "accept-ranges", "content-range"]) {
      const value = upstream.headers.get(header);
      if (value) responseHeaders.set(header, value);
    }
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch {
    return problem("Recording is temporarily unavailable.", 502);
  }
}
