import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { renderInvite } from "./template.mjs";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const inviteToken = /^#[0-9a-f-]{36}\.[\w-]{43}$/i;
const deliverableRoles = new Set(["admin", "member", "viewer"]);

async function body(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 1024) return null;
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { return null; }
}

export function configuration(env) {
  const url = new URL(env.PAI_ORIGIN);
  if (url.protocol !== "https:" || url.origin !== env.PAI_ORIGIN) throw new Error("Set PAI_ORIGIN to the dashboard HTTPS origin");
  if (!env.INVITE_EMAIL_CALLBACK_TOKEN || env.INVITE_EMAIL_CALLBACK_TOKEN.length < 32 ||
    !env.RESEND_API_KEY || !env.INVITE_EMAIL_FROM) throw new Error("Set invite callback authentication and the Resend sender");
  return { pai: url, callbackToken: env.INVITE_EMAIL_CALLBACK_TOKEN, key: env.RESEND_API_KEY, from: env.INVITE_EMAIL_FROM };
}

export function createInviteEmailServer(config, requestFetch = fetch) {
  function prepare(action, deliveryId, payload = {}) {
    return requestFetch(new URL("/api/internal/invite-email", config.pai), {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(5000),
      headers: { "content-type": "application/json", authorization: `Bearer ${config.callbackToken}` },
      body: JSON.stringify({ action, deliveryId, ...payload }),
    });
  }

  async function deliver(deliveryId) {
    const data = await prepare("prepare", deliveryId);
    if (data.status === 204) return 204;
    if (!data.ok) return 503;
    const job = await data.json();
    const url = new URL(job.inviteUrl);
    if (url.origin !== config.pai.origin || url.pathname !== "/join/email" || url.search ||
      !inviteToken.test(url.hash) || !url.hash.startsWith(`#${deliveryId}.`) || !deliverableRoles.has(job.role) ||
      typeof job.email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(job.email) ||
      typeof job.workspaceName !== "string" || !Number.isFinite(Date.parse(job.expiresAt))) return 503;

    const email = await requestFetch("https://api.resend.com/emails", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(8000),
      headers: { authorization: `Bearer ${config.key}`, "content-type": "application/json",
        "idempotency-key": `pai-workspace-invite/${deliveryId}` },
      body: JSON.stringify({ from: config.from, to: [job.email], ...renderInvite(job) }),
    });
    if (email.status === 408 || email.status === 409 || email.status === 429 || email.status >= 500) {
      await email.body?.cancel();
      return 503;
    }
    let messageId = null;
    if (email.ok) {
      const confirmation = await email.json();
      if (typeof confirmation.id !== "string" || !uuid.test(confirmation.id)) return 503;
      messageId = confirmation.id;
    } else {
      // Cloud Tasks should not keep retrying a rejected recipient or sender.
      console.warn("Invitation rejected by email provider", email.status);
      await email.body?.cancel();
    }
    const failureCode = email.status === 403 && /@resend\.dev>?$/i.test(config.from) ? "test_sender"
      : [401, 403].includes(email.status) ? "sender" : "rejected";
    const finished = await prepare("finish", deliveryId, messageId ? { messageId } : { messageId, failureCode });
    return finished.ok ? 204 : 503;
  }

  return createServer(async (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    if (request.method === "GET" && request.url === "/internal/health") {
      response.writeHead(204).end();
      return;
    }
    if (request.method !== "POST" || request.url !== "/internal/workspace-invitations") {
      response.writeHead(404).end();
      return;
    }
    try {
      const input = await body(request);
      if (!input || typeof input.deliveryId !== "string" || !uuid.test(input.deliveryId) || Object.keys(input).length !== 1) {
        response.writeHead(400).end();
        return;
      }
      response.writeHead(await deliver(input.deliveryId)).end();
    } catch {
      // Request bodies can contain sign-in links. Log neither payloads nor thrown fetch errors.
      console.warn("Invitation delivery encountered a transient error");
      response.writeHead(503).end();
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createInviteEmailServer(configuration(process.env)).listen(Number(process.env.PORT ?? 8080), "0.0.0.0");
}
