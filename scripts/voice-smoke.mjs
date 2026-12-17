import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { startVoiceFixture } from "./voice-fixture.mjs";
import pg from "pg";
import { verifyFixture } from "./fixture.mjs";

const base = new URL(process.env.BETTER_AUTH_URL);
const fake = new URL(process.env.VOICE_SERVICE_URL);
const database = new URL(process.env.DATABASE_URL);
await verifyFixture(base);
for (const endpoint of [base, fake, database]) assert(["localhost", "127.0.0.1"].includes(endpoint.hostname));
const token = process.env.VOICE_SERVICE_TOKEN;
const secret = process.env.VOICE_WEBHOOK_SECRET;
assert(token?.length >= 32 && secret?.length >= 32 && token !== secret);

const provisioned = new Map();
const stopVoiceFixture = await startVoiceFixture(async (req, res) => {
  if (req.method === "POST" && req.url === "/v1/test-sessions") {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString());
    provisioned.set(body.callId, body);
    if (body.agent.name === "Timeout fixture") return;
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({
      version: 1, token: randomUUID(), expiresAt: new Date(Date.now() + 120_000).toISOString(),
      offerUrl: new URL("/offer/" + body.callId, fake).href,
    }));
    return;
  }
  if (req.method === "DELETE" && req.url.startsWith("/v1/test-sessions/")) { res.writeHead(204).end(); return; }
  res.writeHead(404).end();
});

function session() {
  const cookies = new Map();
  return async (path, data, method = "POST", origin = base.origin) => {
    const response = await fetch(new URL(path, base), {
      method, redirect: "manual",
      headers: {
        origin, "content-type": "application/json",
        cookie: [...cookies].map(([key, value]) => key + "=" + value).join("; "),
      },
      ...(data !== undefined && { body: JSON.stringify(data) }),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(";")[0];
      cookies.set(pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1));
    }
    return response;
  };
}

async function json(response) {
  assert.equal(response.status, 200, "Unexpected response from " + new URL(response.url).pathname);
  return response.json();
}
function eventFor(callId, type) {
  return { version: 1, id: randomUUID(), callId, type, occurredAt: new Date().toISOString() };
}
async function sendEvent(url, event, age = 0, valid = true) {
  assert.equal(new URL(url).origin, base.origin);
  const body = JSON.stringify(event);
  const stamp = String(Math.floor(Date.now() / 1000) - age);
  const digest = createHmac("sha256", valid ? secret : token).update(stamp + "." + body).digest("hex");
  return fetch(url, { method: "POST", headers: {
    "content-type": "application/json", "x-pai-timestamp": stamp, "x-pai-signature": "sha256=" + digest,
  }, body });
}
const db = new pg.Client({ connectionString: database.href });
const agentPath = "/api/voice/agents";
const testPath = "/api/voice/test-sessions";
const owner = session();
const other = session();
const suffix = randomUUID().slice(0, 8);
const config = {
  name: "Voice smoke", systemPrompt: "Answer simple questions about onboarding.",
  language: "en-IN",
  stt: { provider: "deepgram", model: "test-model" },
  llm: { provider: "gemini", model: "test-model" },
  tts: { provider: "cartesia", voice: "default" },
};

try {
  await db.connect();
  const workspace = async (client, prefix) => {
    await json(await client("/api/auth/sign-up/email", {
      name: "Voice Tester", email: prefix + suffix + "@example.test", password: randomUUID(),
    }));
    return json(await client("/api/auth/organization/create", { name: prefix + suffix, slug: prefix + suffix }));
  };
  const org = await workspace(owner, "voice-");
  await workspace(other, "other-voice-");
  assert.equal((await owner(agentPath, { operation: "create", config }, "POST", "https://elsewhere.example")).status, 403);
  const agentPage = await (await owner("/agents/new", undefined, "GET")).text();
  assert(agentPage.includes("Paytm Money demat onboarding rehearsal"), "New agent editor should prefill the Paytm demo prompt");
  const meeraPage = await (await owner("/agents/new?template=meera", undefined, "GET")).text();
  assert(meeraPage.includes("Meera") && meeraPage.includes("Digital silver on Paytm"), "Meera has a separate campaign draft");
  const create = { operation: "create", requestId: randomUUID(), config: { ...config, firstMessage: "Legacy greeting" } };
  let { id, draftVersion } = await json(await owner(agentPath, create));
  assert.deepEqual(await json(await owner(agentPath, create)), { id, draftVersion });
  assert.deepEqual(await json(await owner(agentPath, { ...create, requestId: create.requestId.toUpperCase() })), { id, draftVersion });
  assert.equal((await owner(agentPath, { ...create, config })).status, 409);
  const noGreeting = { ...create, requestId: randomUUID(), config };
  const noGreetingDraft = await json(await owner(agentPath, noGreeting));
  assert.deepEqual(await json(await owner(agentPath, noGreeting)), noGreetingDraft);
  const tuned = { ...config, idleTimeoutSeconds: 23, tts: { ...config.tts, speed: 1.1 },
    systemPrompt: "Hi {{lead_name}}, ask about {{product_interest}}." };
  const tunedDraft = await json(await owner(agentPath, { ...create, requestId: randomUUID(), config: tuned }));
  const test = { agentId: tunedDraft.id, draftVersion: tunedDraft.draftVersion, rehearsal: "mutual_funds" };
  assert.equal((await owner(testPath, test)).status, 422);
  const timed = await json(await owner(testPath, { ...test, variables: { lead_name: "Riya" } }));
  assert.deepEqual(provisioned.get(timed.callId).agent, { ...tuned, systemPrompt: "Hi Riya, ask about Mutual funds." });
  await owner(testPath, { callId: timed.callId, reason: "ended" }, "DELETE");
  await json(await owner(agentPath, { operation: "publish", agentId: tunedDraft.id, draftVersion: tunedDraft.draftVersion }));
  const saved = await db.query("select configuration from agent_revisions where organization_id=$1 and agent_id=$2", [org.id, tunedDraft.id]);
  assert.deepEqual(saved.rows[0].configuration, tuned);
  assert.equal((await owner(agentPath, { operation: "create", config: { ...config, language: "invalid_code" } })).status, 400);
  assert.equal((await owner(agentPath, { operation: "create", config: { ...config, tts: { ...config.tts, apiKey: "credential" } } })).status, 400);
  assert.equal((await other(testPath, { agentId: id, draftVersion })).status, 404);
  assert.equal((await other(agentPath, { operation: "publish", agentId: id, draftVersion })).status, 404);
  assert.equal((await json(await owner(agentPath, { operation: "publish", agentId: id, draftVersion }))).version, 1);
  assert.equal((await json(await owner(agentPath, { operation: "publish", agentId: id, draftVersion }))).version, 1);

  const draft = { ...config, systemPrompt: "Updated draft. ".repeat(12_000).trim() };
  const stale = draftVersion;
  ({ draftVersion } = await json(await owner(agentPath, { operation: "save", agentId: id, draftVersion, config: draft })));
  assert.equal((await owner(agentPath, create)).status, 409);
  assert.equal((await owner(agentPath, { operation: "publish", agentId: id, draftVersion: stale })).status, 409);
  assert.equal((await owner(testPath, { agentId: id, draftVersion: stale })).status, 409);
  assert.equal((await owner(testPath, { agentId: id, draftVersion, rehearsal: "unrecognised" })).status, 400);
  const call = await json(await owner(testPath, { agentId: id, draftVersion, rehearsal: "digital_silver" }));
  const provision = provisioned.get(call.callId);
  assert.deepEqual(provision.agent, draft);
  assert.equal(provision.rehearsal, "digital_silver");
  assert.equal((await other(testPath, { callId: call.callId, reason: "ended" }, "DELETE")).status, 404);
  const connected = eventFor(call.callId, "connected");
  assert.equal((await sendEvent(provision.eventUrl, connected, 0, false)).status, 401);
  assert.equal((await sendEvent(provision.eventUrl, connected, 600)).status, 401);
  assert.equal((await sendEvent(provision.eventUrl, connected)).status, 200);
  assert.equal((await owner(testPath, { callId: call.callId, reason: "ended" }, "DELETE")).status, 204);
  assert.equal((await db.query("select status from calls where id = $1", [call.callId])).rows[0].status, "ending");
  await db.query("update calls set test_expires_at = now() - interval '1 second' where id = $1", [call.callId]);
  const unconfirmed = await (await owner("/calls", undefined, "GET")).text();
  assert(unconfirmed.includes("Result unavailable"), "Calls must explain missing completion callbacks");
  const done = { ...eventFor(call.callId, "completed"), durationSeconds: 12 };
  assert.equal((await sendEvent(provision.eventUrl, done)).status, 200);
  assert.equal((await sendEvent(provision.eventUrl, done)).status, 200);
  assert.equal((await sendEvent(provision.eventUrl, eventFor(call.callId, "failed"))).status, 200);
  assert.equal((await sendEvent(provision.eventUrl, eventFor(call.callId, "connected"))).status, 200);

  const { rows: [record] } = await db.query(
    "select organization_id, status, kind, lead_id, campaign_id, duration from calls where id = $1", [call.callId],
  );
  assert.deepEqual(record, {
    organization_id: org.id, status: "completed", kind: "browser_test", lead_id: null, campaign_id: null, duration: 12,
  });
  const receipts = await db.query("select id from webhook_events where external_event_id = $1", [done.id]);
  assert.equal(receipts.rowCount, 1);
  await db.query(`insert into calls (organization_id, direction, status, ended_at, extracted_data)
    values ($1, 'outbound', 'completed', now(), '{"simulated": true}'::jsonb)`, [org.id]);
  const list = await (await owner("/calls", undefined, "GET")).text();
  assert(list.includes("Browser test") && list.includes("completed") && list.includes("Sample call"));
  const tests = await (await owner("/calls?kind=test&status=completed&agent=" + id, undefined, "GET")).text();
  assert(tests.includes("/calls/" + call.callId));
  assert(!(await (await owner("/calls?kind=sample", undefined, "GET")).text()).includes("/calls/" + call.callId));
  assert((await (await owner("/agents?q=voice&status=draft", undefined, "GET")).text()).includes("/agents/" + id));
  assert(!(await (await owner("/agents?q=absent", undefined, "GET")).text()).includes("/agents/" + id));
  assert.equal((await owner(testPath, { agentId: id, draftVersion, capture: true, transcriptOnly: true })).status, 400);
  for (const options of [{}, { transcriptOnly: true }, { capture: true }]) {
    const { callId } = await json(await owner(testPath, { agentId: id, draftVersion, ...options }));
    const transcript = [{ speaker: "agent", text: "Synthetic greeting", interrupted: false }];
    const recordingObjectKey = "browser-tests/" + callId + ".wav";
    const artifact = { ...eventFor(callId, "artifacts"), transcript, recordingObjectKey };
    assert.equal((await sendEvent(provision.eventUrl, artifact)).status, 200);
    assert.equal((await sendEvent(provision.eventUrl, artifact)).status, 200);
    const saved = (await db.query("select transcript, recording_object_key from calls where id=$1", [callId])).rows[0];
    assert.deepEqual(saved.transcript, options.capture || options.transcriptOnly ? transcript : null);
    assert.equal(saved.recording_object_key, options.capture ? recordingObjectKey : null);
    assert.equal((await other("/api/voice/recordings/" + callId, undefined, "GET")).status, 404);
    const share = "/api/voice/recordings/" + callId + "/share";
    assert.equal((await other(share, {})).status, 404);
    if (options.capture) {
      const { token } = await json(await owner(share, {}));
      const shared = () => fetch(new URL("/api/voice/shared", base), { headers: { authorization: "Bearer " + token } });
      assert.equal(token.length, 43);
      await db.query("update calls set share_expires_at=now()-interval '1 second' where id=$1", [callId]);
      assert.equal((await shared()).status, 404);
      await json(await owner(share, {}, "DELETE"));
      assert.equal((await db.query("select share_digest from calls where id=$1", [callId])).rows[0].share_digest, null);
    } else assert.equal((await owner(share, {})).status, 404);
    assert.equal((await owner(testPath, { callId, reason: "ended" }, "DELETE")).status, 204);
  }
  const overview = await (await owner("/overview", undefined, "GET")).text();
  assert(/Completed calls<\/dt><dd><span class="sr-only">0<\/span>/.test(overview), "Browser tests and sample calls must not increment the completed calls metric");

  assert(!(await (await other("/calls", undefined, "GET")).text()).includes("Voice smoke"));
  const { rows: [operator] } = await db.query("select id from \"user\" where email = $1", ["other-voice-" + suffix + "@example.test"]);
  await db.query("insert into member (organization_id, user_id, role) values ($1, $2, 'viewer')", [org.id, operator.id]);
  await json(await other("/api/auth/organization/set-active", { organizationId: org.id }));
  assert.equal((await other(testPath, { agentId: id, draftVersion })).status, 403);
  assert.equal((await other(agentPath, { operation: "create", config })).status, 403);
  const metadata = await (await other("/calls/" + call.callId, undefined, "GET")).text();
  assert(metadata.includes("Your role can view call details only.") && !metadata.includes("Synthetic greeting"));
  assert(!(await (await other("/members", undefined, "GET")).text()).includes("Team members"));
  const viewers = await (await owner("/members?role=viewer", undefined, "GET")).text();
  assert(viewers.includes("other-voice-" + suffix + "@example.test"));
  const restricted = await (await other("/agents", undefined, "GET")).text();
  assert(restricted.includes("Agent management is restricted") && !restricted.includes("Voice smoke"));

  const chunkCall = await json(await owner(testPath, { agentId: id, draftVersion, transcriptOnly: true }));
  const part = n => ({ ...eventFor(chunkCall.callId, "artifacts"), part: n, parts: 2,
    transcript: [{ speaker: "agent", text: "Hindi " + n, interrupted: true, captured: true, startMs: n*300, endMs: n*300+100 }] });
  const second = part(1);
  const corrected = part(0);
  for (const event of [second, second]) assert.equal((await sendEvent(provision.eventUrl, event)).status, 200);
  assert.equal((await sendEvent(provision.eventUrl, { ...corrected, parts: 3 })).status, 409);
  assert.equal((await sendEvent(provision.eventUrl, corrected)).status, 200);
  const final = (await db.query("select transcript,extracted_data from calls where id=$1",[chunkCall.callId])).rows[0];
  assert.deepEqual(final.transcript.map(t=>t.text), ["Hindi 0","Hindi 1"]);
  assert(!final.extracted_data.pieces);
  const failureCall = await json(await owner(testPath, { agentId: id, draftVersion }));
  assert.equal((await owner(testPath, { callId: failureCall.callId, reason: "connection_failed" }, "DELETE")).status, 204);
  assert.equal((await db.query("select status from calls where id = $1", [failureCall.callId])).rows[0].status, "ending");
  const late = eventFor(failureCall.callId, "completed");
  assert.equal((await sendEvent(provision.eventUrl, late)).status, 200);
  assert.equal((await db.query("select status from calls where id = $1", [failureCall.callId])).rows[0].status, "completed");
  assert.equal((await json(await owner(agentPath, { operation: "publish", agentId: id, draftVersion }))).version, 2);
  const revisions = await db.query("select configuration from agent_revisions where agent_id = $1 order by version", [id]);
  assert.deepEqual(revisions.rows.map(({ configuration }) => configuration.systemPrompt), [config.systemPrompt, draft.systemPrompt]);

  ({ draftVersion } = await json(await owner(agentPath, { operation: "save", agentId: id, draftVersion, config: { ...draft, name: "Timeout fixture" } })));
  assert.equal((await owner(testPath, { agentId: id, draftVersion })).status, 502);
  const { rows: [timeout] } = await db.query("select status from calls where agent_id = $1 and outcome = 'Voice session could not be started'", [id]);
  assert.equal(timeout.status, "failed");
  console.log("Voice smoke passed: drafts, revisions, provisioning, event authenticity and deduplication, timeout, and workspace access.");
} finally {
  await db.end();
  await stopVoiceFixture();
}
