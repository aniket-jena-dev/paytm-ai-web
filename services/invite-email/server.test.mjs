import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { createInviteEmailServer } from "./server.mjs";

const deliveryId = "11111111-1111-4111-8111-111111111111";
const providerId = "22222222-2222-4222-8222-222222222222";
const config = { pai: new URL("https://pai.example"), callbackToken: "mock-token", key: "mock-key", from: "PAI <invite@example.com>" };
const job = {
  workspaceName: 'R&D <team>', email: "pioneer@example.com", role: "member",
  expiresAt: "2030-06-01T07:00:00Z", inviteUrl: `https://pai.example/join/email#${deliveryId}.${"x".repeat(43)}`,
};

async function worker(t, fakeFetch) {
  const server = createInviteEmailServer(config, fakeFetch).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  return (payload = { deliveryId }) => fetch(`http://127.0.0.1:${server.address().port}/internal/workspace-invitations`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  });
}

test("renders an escaped, recipient-specific invitation and retries with the same provider key and body", async (t) => {
  let sent = false;
  const attempts = [];
  const dispatch = await worker(t, async (url, options) => {
    const payload = JSON.parse(options.body);
    if (String(url).startsWith("https://api.resend.com/")) {
      assert.equal(options.headers.authorization, "Bearer mock-key");
      assert.equal(options.headers["idempotency-key"], `pai-workspace-invite/${deliveryId}`);
      assert.deepEqual(payload.to, ["pioneer@example.com"]);
      assert.match(payload.html, /R&amp;D &lt;team&gt;/);
      assert.ok(payload.text.includes(job.inviteUrl));
      attempts.push(payload);
      return Response.json({ id: providerId });
    }
    assert.equal(options.headers.authorization, "Bearer mock-token");
    if (payload.action === "prepare") return sent ? new Response(null, { status: 204 }) : Response.json(job);
    assert.equal(payload.messageId, providerId);
    if (attempts.length === 1) return new Response(null, { status: 503 });
    sent = true;
    return new Response(null, { status: 204 });
  });
  assert.equal((await dispatch()).status, 503);
  assert.equal((await dispatch()).status, 204);
  assert.equal((await dispatch()).status, 204);
  assert.equal(attempts.length, 2);
  assert.deepEqual(attempts[0], attempts[1]);
});

test("ignores revoked work and refuses an outside sign-in URL", async (t) => {
  let calls = 0;
  const dispatch = await worker(t, async () => {
    calls++;
    assert.ok(calls <= 2);
    return calls === 1 ? new Response(null, { status: 204 }) :
      Response.json({ ...job, inviteUrl: job.inviteUrl.replace("pai.example", "example.org") });
  });
  assert.equal((await dispatch({ email: "attacker@example.com", deliveryId })).status, 400);
  assert.equal((await dispatch()).status, 204);
  assert.equal((await dispatch()).status, 503);
  assert.equal(calls, 2);
});

test("reports a permanent sender rejection without returning provider content", async t => {
  let receipt;
  const dispatch = await worker(t, async (url, options) => {
    if (String(url).startsWith("https://api.resend.com/")) return new Response("private", { status: 403 });
    const data = JSON.parse(options.body);
    if (data.action === "prepare") return Response.json(job);
    receipt = data;
    return new Response(null, { status: 204 });
  });
  assert.equal((await dispatch()).status, 204);
  assert.deepEqual(receipt, { action: "finish", deliveryId, messageId: null, failureCode: "sender" });
});
