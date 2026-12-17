import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import { generateVAPIDKeys } from "web-push";
import { notification, testNotification } from "./events";
import { deliver, inboxCommand, pushCommand, subscriptionSchema, vapid } from "./transport";

const credentials = { subject: "mailto:qa@example.test", ...generateVAPIDKeys() };
const device = {
  endpoint: "https://fcm.googleapis.com/fcm/send/fixture",
  keys: { p256dh: generateVAPIDKeys().publicKey, auth: randomBytes(16).toString("base64url") },
};

test("accept only real curve points, known HTTPS push origins and nonempty preferences", () => {
  const command = { action: "save", organizationId: randomUUID(), subscription: device,
    preferences: { calls: true, campaigns: false, imports: false } };
  assert(pushCommand.safeParse(command).success);
  assert(!pushCommand.safeParse({ ...command, userId: randomUUID() }).success);
  assert(!pushCommand.safeParse({ ...command, preferences: { ...command.preferences, calls: false } }).success);
  for (const endpoint of ["https://localhost/notify", "https://fcm.googleapis.com.example.test/fcm/send/id",
    "http://web.push.apple.com/abc", "https://user@web.push.apple.com/path", "https://fcm.googleapis.com:8080/fcm/send/id"]) {
    assert(!subscriptionSchema.safeParse({ ...device, endpoint }).success);
  }
  assert(!subscriptionSchema.safeParse({ ...device, keys: { ...device.keys, p256dh: "a".repeat(87) } }).success);
});

test("inbox requests cannot choose a recipient or mark arbitrary payloads as read", () => {
  const organizationId = randomUUID();
  assert(inboxCommand.safeParse({ action: "read", organizationId, id: randomUUID() }).success);
  assert(!inboxCommand.safeParse({ action: "read", organizationId }).success);
  assert(!inboxCommand.safeParse({ action: "readAll", organizationId, userId: randomUUID() }).success);
  assert(!inboxCommand.safeParse({ action: "inbox", organizationId: "bad" }).success);
});

test("a mismatched VAPID pair disables Web Push", () => {
  const env = { ...process.env, VAPID_SUBJECT: credentials.subject,
    VAPID_PUBLIC_KEY: credentials.publicKey, VAPID_PRIVATE_KEY: credentials.privateKey };
  assert.deepEqual(vapid(env), credentials);
  assert.equal(vapid({ ...env, VAPID_PUBLIC_KEY: device.keys.p256dh }), null);
});

test("Web Push signs and encrypts before delivery, respects terminal and retryable provider responses", async () => {
  const results = new Map([[201, "accepted"], [404, "expired"], [410, "expired"], [429, "unavailable"], [503, "unavailable"]]);
  for (const [status, expected] of results) {
    let request: RequestInit | undefined;
    const result = await deliver(device, testNotification, credentials, async (_, options) => {
      request = options;
      return new Response(null, { status });
    });
    assert.equal(result, expected);
    assert.equal(request?.redirect, "error");
    const headers = new Headers(request?.headers);
    assert.match(headers.get("authorization") ?? "", /^vapid /);
    assert.equal(headers.get("content-encoding"), "aes128gcm");
    assert.equal(headers.get("ttl"), "300");
    assert(request?.body instanceof Uint8Array);
    assert(!Buffer.from(request.body).includes(testNotification.title));
  }
});

test("alerts link to a specific result, label simulations and omit customer information", () => {
  const id = randomUUID();
  const call = notification({ category: "calls", kind: "simulation", result: "completed", id });
  assert.equal(call.path, "/calls/" + id);
  assert.match(call.title, /Simulated call/);
  const pause = notification({ category: "campaigns", result: "paused", id, version: 2 });
  assert.equal(pause.path, "/campaigns/" + id);
  assert.equal(pause.tag, notification({ category: "campaigns", result: "paused", id, version: 2 }).tag);
  assert.notEqual(pause.tag, notification({ category: "campaigns", result: "paused", id, version: 4 }).tag);
  assert.equal(notification({ category: "imports", id }).path, "/leads?batch=" + id);
  assert.deepEqual(Object.keys(call).sort(), ["body", "path", "tag", "title"]);
});
