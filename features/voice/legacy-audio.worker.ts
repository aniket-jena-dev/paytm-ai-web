import { estimateCues, type Cue, type Turn } from "./timing";

const maxBytes = 40_000_000;
export type AnalysisResult = { kind: "ready"; blob: Blob; cues: Cue[] } | { kind: "stream" } | { kind: "failed" };

// Only older calls need analysis. Reuse the same bytes for playback.
async function analyze({ data }: MessageEvent<{ src: string; turns: Turn[] }>): Promise<AnalysisResult> {
  // The alignment algorithm cannot match longer transcripts.
  if (data.turns.length > 120) return { kind: "stream" };
  const response = await fetch(data.src, { cache: "no-store", mode: "same-origin", signal: AbortSignal.timeout(60_000) });
  if (!response.ok || !response.body || Number(response.headers.get("content-length")) > maxBytes) {
    await response.body?.cancel();
    return { kind: response.ok && response.body ? "stream" : "failed" };
  }
  // Chunked responses may not have a Content-Length header.
  let bytes = 0;
  const limited = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      bytes += chunk.byteLength;
      if (bytes > maxBytes) controller.terminate();
      else controller.enqueue(chunk);
    },
  }));
  const buffer = await new Response(limited).arrayBuffer();
  if (bytes > maxBytes) return { kind: "stream" };
  if (!bytes) return { kind: "failed" };
  return { kind: "ready", blob: new Blob([buffer], { type: "audio/wav" }), cues: estimateCues(buffer, data.turns) };
}

self.onmessage = event => {
  void analyze(event).then(result => self.postMessage(result), () => self.postMessage({ kind: "failed" }));
};
