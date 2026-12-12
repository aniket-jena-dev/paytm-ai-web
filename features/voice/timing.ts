export type Turn = { speaker: "caller" | "agent"; text: string; interrupted: boolean };
type Span = { start: number; end: number };
export type Cue = Span & { index: number };

// Pipecat CallCapture writes 16 kHz PCM16, caller left and agent right.
// Compare speech energy to each channel's noise floor in 20 ms windows.
export function estimateCues(buffer: ArrayBuffer, turns: Turn[]): Cue[] {
  if (buffer.byteLength < 44) return [];
  const view = new DataView(buffer);
  const header = new TextDecoder().decode(new Uint8Array(buffer, 0, 44));
  if (!header.startsWith("RIFF") || header.slice(8, 12) !== "WAVE" || header.slice(36, 40) !== "data" ||
      view.getUint16(20, true) !== 1 || view.getUint16(22, true) !== 2 || view.getUint16(34, true) !== 16 ||
      view.getUint32(24, true) !== 16000) return [];
  const pcm = new Int16Array(buffer, 44, Math.floor((buffer.byteLength - 44) / 2));
  const result: Cue[] = [];
  for (const channel of [0, 1]) {
    const indexes = turns.flatMap((turn, i) => turn.speaker === (channel ? "agent" : "caller") ? [i] : []);
    if (!indexes.length) continue;
    const energy: number[] = [];
    for (let i = channel; i + 640 <= pcm.length; i += 640) {
      let sum = 0;
      for (let j = i; j < i + 640; j += 2) sum += pcm[j] ** 2;
      energy.push(Math.sqrt(sum / 320));
    }
    const sorted = [...energy].sort((a,b) => a-b);
    const threshold = Math.max(110, (sorted[Math.floor(sorted.length * .2)] ?? 0) * 3,
      (sorted[Math.floor(sorted.length * .98)] ?? 0) * .07);
    const spans: Span[] = [];
    energy.forEach((rms, i) => {
      if (rms < threshold) return;
      const previous = spans.at(-1);
      if (previous && i / 50 - previous.end < .24) previous.end = (i+1)/50;
      else spans.push({ start: i / 50, end: (i+1) / 50 });
    });
    const speech = spans.filter(s => s.end - s.start >= .1);
    if (speech.length < indexes.length) continue; // Don't invent missing timestamps.
    const breaks = speech.slice(1).map((span, i) => ({ i: i+1, pause: span.start - speech[i].end }))
      .sort((a,b) => b.pause-a.pause).slice(0, indexes.length-1);
    const split = new Set(breaks.map(b => b.i));
    let turn = 0;
    speech.forEach((span, i) => {
      if (split.has(i)) turn++;
      result.push({ ...span, index: indexes[turn] });
    });
  }
  return result.sort((a,b) => a.start - b.start);
}

export function timestamp(seconds: number) {
  const total = Math.floor(seconds);
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}
