// Read only local files. Do not import the app, contact providers or print credentials.
import { existsSync, readFileSync } from "node:fs";
import { createECDH } from "node:crypto";
import { parseEnv } from "node:util";

function read(file) {
  try {
    return parseEnv(readFileSync(new URL(file, import.meta.url), "utf8"));
  } catch {
    console.error("Missing or invalid local file", file);
    process.exitCode = 1;
    return {};
  }
}

function check(label, ok) {
  console.log(ok ? "PASS" : "CHECK", label);
  if (!ok) process.exitCode = 1;
}

function loopback(value, protocol) {
  if (!value || !URL.canParse(value)) return false;
  const url = new URL(value);
  return protocol.includes(url.protocol) && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
}

const override = "../.env.development.local";
const web = { ...read("../.env.local"), ...(existsSync(new URL(override, import.meta.url)) ? read(override) : {}) };
const voice = read("../../services/voice-agent-service/server/.env.local");
const worker = read("../services/invite-email/.env.local");
const valid = value => Boolean(value && value !== "[SENSITIVE]");
const local = value => loopback(value, ["http:", "https:"]);
const matches = (a, b) => valid(a) && a.length >= 32 && a === b;
check("Dashboard and voice callbacks use matching local origins",
  local(web.BETTER_AUTH_URL) && web.BETTER_AUTH_URL === voice.PAI_ORIGIN &&
  local(web.VOICE_SERVICE_URL) && web.VOICE_SERVICE_URL === voice.VOICE_PUBLIC_ORIGIN);
check("Local database or proxy selected", !Object.hasOwn(web, "PAI_CLOUD_SQL") &&
  loopback(web.DATABASE_URL, ["postgresql:", "postgres:"]));
if (URL.canParse(web.DATABASE_URL)) {
  const port = new URL(web.DATABASE_URL).port || "5432";
  console.log(port === "5433" ? "WARNING Port 5433 is the live Mumbai proxy." : "Database port", port);
}
if (web.VAPID_PUBLIC_KEY || web.VAPID_PRIVATE_KEY || web.VAPID_SUBJECT) {
  let matches = false;
  try {
    const pair = createECDH("prime256v1");
    pair.setPrivateKey(Buffer.from(web.VAPID_PRIVATE_KEY, "base64url"));
    matches = pair.getPublicKey().toString("base64url") === web.VAPID_PUBLIC_KEY;
  } catch { /* Do not log private key material. */ }
  check("Web Push key pair matches and contact is present", matches && valid(web.VAPID_SUBJECT));
} else {
  console.log("Web Push is disabled. See docs/workspace-notifications.md.");
}
check("Auth signing secret present", valid(web.BETTER_AUTH_SECRET) && web.BETTER_AUTH_SECRET.length >= 32);
check("Voice service and webhook secrets match across services",
  matches(web.VOICE_SERVICE_TOKEN, voice.VOICE_SERVICE_TOKEN) &&
  matches(web.VOICE_WEBHOOK_SECRET, voice.VOICE_WEBHOOK_SECRET) && web.VOICE_SERVICE_TOKEN !== web.VOICE_WEBHOOK_SECRET);
check("Speech, model and recording configuration present",
  [voice.DEEPGRAM_API_KEY, voice.GOOGLE_API_KEY, voice.GCS_CALL_RECORDINGS_BUCKET].every(valid));
check("Invitation callback token matches", matches(web.INVITE_EMAIL_CALLBACK_TOKEN, worker.INVITE_EMAIL_CALLBACK_TOKEN));
check("Invitation queue, sender and worker configured",
  [web.INVITE_EMAIL_QUEUE, web.INVITE_EMAIL_WORKER_URL, web.INVITE_EMAIL_GCP_AUDIENCE,
    worker.INVITE_EMAIL_FROM, worker.RESEND_API_KEY].every(valid) &&
  web.INVITE_EMAIL_LOCAL_ADC === "enabled" && worker.PAI_ORIGIN?.startsWith("https://") &&
  worker.PAI_ORIGIN === web.PAI_PUBLIC_ORIGIN);
console.log("File checks only. A loopback database proxy can connect to production.");
