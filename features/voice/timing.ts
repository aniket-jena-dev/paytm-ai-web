export type Turn = { speaker: "caller" | "agent"; text: string; interrupted: boolean; startMs?: number; endMs?: number; partial?: boolean; captured?: boolean };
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
  const result: (Span & {speaker: Turn['speaker']})[] = [];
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
    for (const span of speech) result.push({ ...span, speaker: channel ? "agent" : "caller" });
  }
  // Microphone bleed entirely inside a synthesized sentence is not
  // evidence of a second turn. Keep overlaps at either boundary.
  const agent = result.filter(s => s.speaker === "agent");
  const audible = result.filter(s => s.speaker === "agent" ||
    !agent.some(a => a.start < s.start && a.end > s.end));
  return alignSpeech(audible.sort((a,b) => a.start - b.start), turns);
}

// Align both channels in one pass. Ignore stray noise and leave a turn
// untimed when its speech is missing. Never assign later speech backwards.
export function alignSpeech(spans: (Span & {speaker: Turn["speaker"]})[], turns: Turn[]) {
  const n = spans.length;
  if (!n || n > 5000 || turns.length > 120) return [];
  const paths: Int32Array[] = [];
  const noise = (s: Span) => Math.min(4, (s.end - s.start) * 3);
  let cost = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) cost[i+1] = cost[i] + noise(spans[i]);
  for (const turn of turns) {
    const next = new Float64Array(n + 1);
    const path = new Int32Array(n + 1);
    paths.push(path);
    const expected = Math.max(.35, turn.text.length / 16);
    for (let i = 0; i <= n; i++) {
      next[i] = cost[i] + 3; // no matching speech
      if (!i) continue;
      const skip = next[i-1] + noise(spans[i-1]);
      if (skip < next[i]) { next[i] = skip; path[i] = -1; }
      let speech = 0, penalty = 0;
      for (let j = i-1; j >= 0 && i-j <= 64; j--) {
        const span = spans[j];
        if (span.speaker !== turn.speaker) {
          if (j === i-1 || span.end - span.start > .35) break;
          penalty += noise(span);
          continue;
        }
        speech += span.end - span.start;
        const duration = spans[i-1].end - span.start;
        if (duration - speech > 8) break;
        if (j < i-1) penalty += 2 * Math.max(0, spans[j+1].start - span.end - .65);
        const loss = Math.abs(Math.log(duration / expected)) + penalty;
        if (cost[j] + loss < next[i]) { next[i] = cost[j] + loss; path[i] = i-j; }
      }
    }
    cost = next;
  }
  const cues: Cue[] = [];
  for (let i = n, index = turns.length-1; index >= 0 && i;) {
    const length = paths[index][i];
    if (length === -1) { i--; continue; }
    const end = i;
    i -= length;
    for (let j = i; j < end; j++) {
      const { start, end: stop, speaker } = spans[j];
      if (speaker === turns[index].speaker) cues.push({ start, end: stop, index });
    }
    index--;
  }
  return cues.sort((a,b) => a.start - b.start);
}

export function possiblyIncomplete(turns: Turn[]) {
  if (turns.some(t => t.partial)) return true;
  if (turns.some(t => t.captured)) return false;
  return turns.length >= 120 || turns.some(t => t.text.length >= 1000) ||
    new TextEncoder().encode(turns.map(t => t.text).join("")).length >= 7497;
}

export function timestamp(seconds: number) {
  const total = Math.floor(seconds);
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}
