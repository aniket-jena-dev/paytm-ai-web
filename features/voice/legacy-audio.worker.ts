import { estimateCues, type Turn } from "./timing";

// Only older calls need analysis. Reuse the same bytes for playback.
async function analyze({ data }: MessageEvent<{ src: string; turns: Turn[] }>) {
  const response = await fetch(data.src, { cache: "no-store", mode: "same-origin" });
  if (!response.ok || Number(response.headers.get("content-length")) > 40_000_000) {
    self.postMessage({});
    return;
  }
  const buffer = await response.arrayBuffer();
  self.postMessage({ blob: new Blob([buffer], { type: "audio/wav" }), cues: estimateCues(buffer, data.turns) });
}

self.onmessage = event => { void analyze(event).catch(() => self.postMessage({})); };
