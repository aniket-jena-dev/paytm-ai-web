import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { callback, dialOnce, twilioConfig, validCallback } from "./twilio";

const config = {
  TWILIO_IVR_TEST: "enabled", TWILIO_ACCOUNT_SID: "AC" + "a".repeat(32), TWILIO_AUTH_TOKEN: "example".repeat(5),
  TWILIO_TEST_CAMPAIGN_ID: randomUUID(), TWILIO_TEST_OPERATOR_ID: randomUUID(),
  TWILIO_TEST_FROM: "+12025550100", TWILIO_TEST_TO: "+12025550101", BETTER_AUTH_URL: "https://pai.example.test",
} as const;

test("IVR requires explicit activation and verified callback fields", () => {
  assert.equal(twilioConfig({}), undefined);
  assert.equal(twilioConfig({ ...config, TWILIO_IVR_TEST: "" }), undefined);
  assert.ok(twilioConfig(config));
  const url = callback(config, randomUUID(), "status");
  const params = new URLSearchParams({ To: config.TWILIO_TEST_TO, From: config.TWILIO_TEST_FROM, AccountSid: config.TWILIO_ACCOUNT_SID });
  const signature = createHmac("sha1", config.TWILIO_AUTH_TOKEN).update(url + "AccountSid" + config.TWILIO_ACCOUNT_SID +
    "From" + config.TWILIO_TEST_FROM + "To" + config.TWILIO_TEST_TO).digest("base64");
  assert.ok(validCallback(config, url, signature, params));
  assert.ok(!validCallback(config, url + "x", signature, params));
  params.set("To", "+12025550122");
  assert.ok(!validCallback(config, url, signature, params));
});

test("fixed destination and single attempt even on timeout", async () => {
  let attempts = 0;
  await assert.rejects(dialOnce(config, randomUUID(), async (_, init) => {
    attempts++;
    const form = new URLSearchParams(String(init?.body));
    assert.equal(form.get("To"), config.TWILIO_TEST_TO);
    assert.match(form.get("Twiml") ?? "", /Gather numDigits="1"/);
    throw Error("timeout");
  }), /timeout/);
  assert.equal(attempts, 1);
});
