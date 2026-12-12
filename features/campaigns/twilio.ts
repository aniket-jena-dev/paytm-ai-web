import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const number = z.string().regex(/^\+[1-9]\d{7,14}$/);
const configuration = z.object({
  TWILIO_IVR_TEST: z.literal("enabled"),
  TWILIO_ACCOUNT_SID: z.string().regex(/^AC[0-9a-fA-F]{32}$/),
  TWILIO_AUTH_TOKEN: z.string().min(24),
  TWILIO_TEST_FROM: number,
  TWILIO_TEST_TO: number,
  TWILIO_TEST_CAMPAIGN_ID: z.uuid(),
  TWILIO_TEST_OPERATOR_ID: z.uuid(),
  BETTER_AUTH_URL: z.string().regex(/^https:\/\/[a-zA-Z0-9.-]+\/?$/),
}).refine(env => env.TWILIO_TEST_FROM !== env.TWILIO_TEST_TO);

export function twilioConfig(env: Record<string, string | undefined> = process.env) {
  return configuration.safeParse(env).data;
}
type Config = z.infer<typeof configuration>;

export function callback(config: Config, id: string, type: "status" | "response") {
  return new URL("/api/twilio/" + id + "/" + type, config.BETTER_AUTH_URL).href;
}

export function validCallback(config: Config, url: string, signature: string, params: URLSearchParams) {
  const keys = Array.from(params.keys()).sort();
  if (new Set(keys).size !== keys.length || params.get("AccountSid") !== config.TWILIO_ACCOUNT_SID ||
      params.get("To") !== config.TWILIO_TEST_TO || params.get("From") !== config.TWILIO_TEST_FROM) return false;
  const signed = url + keys.map(key => key + params.get(key)).join("");
  const expected = createHmac("sha1", config.TWILIO_AUTH_TOKEN).update(signed).digest("base64");
  const actual = Buffer.from(signature);
  return actual.length === expected.length && timingSafeEqual(Buffer.from(expected), actual);
}

export async function dialOnce(config: Config, id: string, send: typeof fetch = fetch) {
  const sid = config.TWILIO_ACCOUNT_SID;
  const xml = '<Response><Gather numDigits="1" timeout="6" method="POST" action="' + callback(config, id, "response") +
    '"><Say>This is a P A I test call you requested. Press one to confirm the test. No other input is needed.</Say></Gather><Hangup/></Response>';
  const body = new URLSearchParams({ From: config.TWILIO_TEST_FROM, To: config.TWILIO_TEST_TO,
    Twiml: xml, Timeout: "20", TimeLimit: "45", StatusCallback: callback(config, id, "status"), StatusCallbackMethod: "POST" });
  const response = await send("https://api.twilio.com/2010-04-01/Accounts/" + sid + "/Calls.json", {
    method: "POST", signal: AbortSignal.timeout(8000), redirect: "error", cache: "no-store", body,
    headers: { authorization: "Basic " + Buffer.from(sid + ":" + config.TWILIO_AUTH_TOKEN).toString("base64") },
  });
  if (response.status >= 400 && response.status < 500) return null;
  if (!response.ok) throw new Error("Dispatch unconfirmed");
  return z.object({sid: z.string().regex(/^CA[\da-f]{32}$/i)}).parse(await response.json()).sid;
}
