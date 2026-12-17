import { createECDH, ECDH } from "node:crypto";
import { generateRequestDetails } from "web-push";
import { z } from "zod";
import type { notification } from "./events";

function validPoint(key: string) {
  try {
    const point = Buffer.from(key, "base64url");
    return point[0] === 4 && ECDH.convertKey(point, "prime256v1").length === 65;
  } catch { return false; }
}

// A stored endpoint becomes an outbound server request. Only accept browser
// push providers and never follow redirects, including on subsequent sends.
const endpoint = z.string().max(2048).refine(value => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || url.port || url.hash ||
      url.href !== value || url.pathname === "/") return false;
  return (url.hostname === "fcm.googleapis.com" && /^\/(fcm|wp)\//.test(url.pathname)) ||
    url.hostname === "updates.push.services.mozilla.com" ||
    url.hostname === "web.push.apple.com" || url.hostname.endsWith(".notify.windows.com");
});

export const subscriptionSchema = z.strictObject({
  endpoint,
  keys: z.strictObject({
    p256dh: z.string().regex(/^[\w-]{87}$/).refine(validPoint),
    auth: z.string().regex(/^[\w-]{22}$/),
  }),
});

export const preferenceSchema = z.strictObject({
  calls: z.boolean(), campaigns: z.boolean(), imports: z.boolean(),
}).refine(p => p.calls || p.campaigns || p.imports);

export const pushCommand = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("save"), organizationId: z.uuid(), subscription: subscriptionSchema, preferences: preferenceSchema }),
  z.strictObject({ action: z.enum(["status", "test", "disable"]), organizationId: z.uuid(), endpoint }),
]);

export const inboxCommand = z.discriminatedUnion("action", [
  z.strictObject({ action: z.enum(["inbox", "unread", "readAll"]), organizationId: z.uuid() }),
  z.strictObject({ action: z.literal("read"), organizationId: z.uuid(), id: z.uuid() }),
]);

export function vapid(env = process.env) {
  const { VAPID_SUBJECT: subject, VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey } = env;
  if (!subject || !publicKey || !privateKey ||
      !(subject.startsWith("mailto:") && z.email().safeParse(subject.slice(7)).success ||
        z.url({ protocol: /^https$/ }).safeParse(subject).success)) return null;
  try {
    const pair = createECDH("prime256v1");
    pair.setPrivateKey(Buffer.from(privateKey, "base64url"));
    if (pair.getPublicKey().toString("base64url") !== publicKey) return null;
    return { subject, publicKey, privateKey };
  } catch { return null; }
}

export async function deliver(subscription: z.infer<typeof subscriptionSchema>,
  message: ReturnType<typeof notification>, credentials: NonNullable<ReturnType<typeof vapid>>, send = fetch) {
  if (!subscriptionSchema.safeParse(subscription).success) return "expired";
  try {
    const request = generateRequestDetails(subscription, JSON.stringify(message), {
      TTL: 300, vapidDetails: credentials, urgency: "normal",
    });
    const response = await send(subscription.endpoint, {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
      headers: Object.fromEntries(Object.entries(request.headers).map(([key, value]) => [key, String(value)])),
      body: Uint8Array.from(request.body),
    });
    await response.body?.cancel();
    if (response.status === 404 || response.status === 410) return "expired";
    return response.ok ? "accepted" : "unavailable";
  } catch {
    // Provider errors may include the full endpoint or encryption material.
    return "unavailable";
  }
}
