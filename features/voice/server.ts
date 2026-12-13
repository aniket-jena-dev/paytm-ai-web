import "server-only";

import { getWorkspaceAccess } from "@/lib/authorization";
import { hasWorkspacePermission } from "@/lib/workspace-permissions";
import { voicePresets } from "./contract";

export async function voiceAdmin() {
  const access = await getWorkspaceAccess();
  if (!access?.active || !hasWorkspacePermission(access.active.role, "voice:manage")) return null;
  return { ...access.active, userId: access.user.id };
}

export function sameOrigin(request: Request) {
  const base = process.env.BETTER_AUTH_URL;
  return !!base && request.headers.get("origin") === new URL(base).origin;
}

export function voiceService() {
  const { VOICE_SERVICE_URL: serviceUrl, VOICE_SERVICE_TOKEN: token, VOICE_WEBHOOK_SECRET: secret, BETTER_AUTH_URL: callbackBase } = process.env;
  if (!serviceUrl || !token || token.length < 32 || !secret || secret.length < 32 || token === secret || !callbackBase) return null;
  try {
    const url = new URL(serviceUrl);
    const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    if (url.protocol !== "https:" && !(loopback && url.protocol === "http:")) return null;
    return { url, token, eventUrl: new URL("/api/voice/events", callbackBase).href };
  } catch { return null; }
}

export async function getVoicePresets(service: NonNullable<ReturnType<typeof voiceService>>) {
  try {
    const response = await fetch(new URL("/v1/test-presets", service.url), {
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3500),
      headers: { authorization: "Bearer " + service.token },
    });
    if (!response.ok) return undefined;
    const body = await readBody(response, 8 * 1024);
    const parsed = voicePresets.safeParse(body && JSON.parse(body.toString("utf8")));
    return parsed.success ? parsed.data : undefined;
  } catch { return undefined; }
}

export async function readBody(request: Pick<Request, "body">, limit: number) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(parts, size);
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return null;
      }
      parts.push(value);
    }
  } finally { reader.releaseLock(); }
}

export async function readJson(request: Request, limit = 64 * 1024) {
  try {
    const body = await readBody(request, limit);
    return body ? JSON.parse(body.toString("utf8")) as unknown : null;
  } catch { return null; }
}

export function problem(message: string, status: number) {
  return Response.json({ error: message }, { status });
}
