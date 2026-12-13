import "server-only";
import { problem, voiceService } from "./server";

export async function streamRecording(request: Request, id: string) {
  const service = voiceService();
  if (!service) return problem("Recording service is unavailable.", 503);

  const headers = new Headers({ authorization: "Bearer " + service.token });
  const range = request.headers.get("range");
  if (range) headers.set("range", range);
  const timeout = new AbortController();
  const deadline = setTimeout(() => timeout.abort(), 45_000);
  try {
    const upstream = await fetch(new URL("/v1/test-recordings/" + id, service.url), {
      headers, redirect: "error", cache: "no-store", signal: AbortSignal.any([request.signal, timeout.signal]),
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
      "referrer-policy": "no-referrer",
      "x-robots-tag": "noindex, nofollow",
      "x-content-type-options": "nosniff",
    });
    for (const header of ["content-length", "accept-ranges", "content-range"]) {
      const value = upstream.headers.get(header);
      if (value) responseHeaders.set(header, value);
    }
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch {
    return problem("Recording is temporarily unavailable.", 502);
  } finally {
    // Once headers arrive, a slow transfer should still finish.
    clearTimeout(deadline);
  }
}
