import assert from "node:assert/strict";
import test from "node:test";
import { alignSpeech, possiblyIncomplete, estimateCues, type Turn } from "./timing";

const turns: Turn[] = ["caller", "agent", "caller"].map((speaker) => ({
  speaker: speaker === "caller" ? "caller" : "agent", text: "Example", interrupted: false,
}));

test("stereo speech maps to the caller and agent including an interruption", () => {
  const wav = new ArrayBuffer(44 + 16000 * 4 * 5);
  const bytes = Buffer.from(wav);
  bytes.write("RIFF"); bytes.write("WAVE", 8); bytes.write("data", 36);
  bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(2, 22); bytes.writeUInt32LE(16000, 24); bytes.writeUInt16LE(16, 34);
  for (let i = 0; i < 80000; i++) {
    if (i < 16000 || i >= 48000) bytes.writeInt16LE(700, 44 + i * 4);
    if (i >= 32000 && i < 56000) bytes.writeInt16LE(900, 46 + i * 4);
  }
  const cues = estimateCues(wav, turns);
  assert.deepEqual(cues.map(c => c.start), [0, 2, 3]);
  assert.deepEqual(cues.filter(c => c.start <= 3.2 && c.end > 3.2).map(c => c.index), [1, 2]);
  assert.deepEqual(cues.filter(c => c.start <= 1.4 && c.end > 1.4), []);
  bytes.fill(0, 44);
  assert.deepEqual(estimateCues(wav, turns), []);
  assert.deepEqual(estimateCues(new ArrayBuffer(3), turns), []);
});

test("adjacent caller turns cannot slip past the next answer", () => {
  const spans = [38,44,49,64,68].map((start,i) => ({
    start, end: start + [5,2,12,1,11][i], speaker: (i===2 || i===4 ? "agent" : "caller") as Turn["speaker"],
  }));
  const sequence = spans.map((s,i) => ({ speaker:s.speaker, text:"x".repeat([54,43,199,17,190][i]), interrupted:false }));
  const cues = alignSpeech(spans, [...sequence, turns[0]]);
  assert.deepEqual(cues.map(c=>c.index),[0,1,2,3,4]);
  assert.equal(possiblyIncomplete([{...turns[0], text:"x".repeat(1000)}]),true);
  assert.equal(possiblyIncomplete([{...turns[0], captured:true, partial:true}]),true);
});
