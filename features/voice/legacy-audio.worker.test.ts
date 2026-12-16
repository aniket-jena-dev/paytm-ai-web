import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import type { AnalysisResult } from "./legacy-audio.worker";
import type { Turn } from "./timing";

// Exercise the worker's actual message boundary without a browser or a live recording.
const scope: {
  onmessage?: (event: MessageEvent<{ src: string; turns: Turn[] }>) => void;
  postMessage?: (result: AnalysisResult) => void;
} = {};
const original = Object.getOwnPropertyDescriptor(globalThis, "self");
before(async () => {
  Object.defineProperty(globalThis, "self", { configurable: true, value: scope });
  await import("./legacy-audio.worker");
});
after(() => {
  if (original) Object.defineProperty(globalThis, "self", original);
  else Reflect.deleteProperty(globalThis, "self");
});

function analyze(count = 1) {
  const turns: Turn[] = Array.from({ length: count }, () => ({ speaker: "agent", text: "Hello", interrupted: false }));
  return new Promise<AnalysisResult>(resolve => {
    scope.postMessage = resolve;
    assert.ok(scope.onmessage);
    scope.onmessage(new MessageEvent("message", { data: { src: "https://example.invalid/test.wav", turns } }));
  });
}

test("analysis returns the original bytes even when no speech can be aligned", async t => {
  const bytes = new Uint8Array(44);
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(bytes));
  const result = await analyze();
  assert.equal(result.kind, "ready");
  assert.deepEqual(new Uint8Array(await result.blob.arrayBuffer()), bytes);
  assert.deepEqual(result.cues, []);
  assert.equal(fetch.mock.callCount(), 1);
});

test("missing, empty and interrupted downloads request explicit retry", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 404 }));
  assert.deepEqual(await analyze(), { kind: "failed" });
  fetch.mock.mockImplementation(async () => new Response(""));
  assert.deepEqual(await analyze(), { kind: "failed" });
  fetch.mock.mockImplementation(async () => { throw new Error("offline"); });
  assert.deepEqual(await analyze(), { kind: "failed" });
  assert.equal(fetch.mock.callCount(), 3);
});

test("long transcripts skip analysis and oversized downloads switch to streaming", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response("x", { headers: { "content-length": "40000001" } }));
  assert.deepEqual(await analyze(121), { kind: "stream" });
  assert.equal(fetch.mock.callCount(), 0);
  assert.deepEqual(await analyze(), { kind: "stream" });
  const chunked = new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(40_000_001)); } });
  fetch.mock.mockImplementation(async () => new Response(chunked));
  assert.deepEqual(await analyze(), { kind: "stream" });
  assert.equal(fetch.mock.callCount(), 2);
});
