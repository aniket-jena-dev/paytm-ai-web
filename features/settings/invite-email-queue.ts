import "server-only";

import { getVercelOidcToken } from "@vercel/oidc";
import { GoogleAuth, IdentityPoolClient } from "google-auth-library";

const queuePath = /^projects\/[a-z0-9-]+\/locations\/[a-z0-9-]+\/queues\/[a-zA-Z0-9_-]+$/;
const federationAudience = /^\/\/iam\.googleapis\.com\/projects\/\d+\/locations\/global\/workloadIdentityPools\/[a-z0-9-]+\/providers\/[a-z0-9-]+$/;
const cloudRunOrigin = /^https:\/\/[a-z0-9.-]+\.run\.app$/;

function emailQueue() {
  const { INVITE_EMAIL_QUEUE: queue, INVITE_EMAIL_WORKER_URL: worker, INVITE_EMAIL_GCP_AUDIENCE: audience } = process.env;
  if (!queue || !queuePath.test(queue) || !worker || !cloudRunOrigin.test(worker)) return null;
  if (process.env.NODE_ENV === "development" && !process.env.VERCEL &&
      process.env.INVITE_EMAIL_LOCAL_ADC === "enabled" &&
      /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(process.env.BETTER_AUTH_URL ?? "")) {
    // The private worker calls the deployed dashboard, even when a developer queues a job.
    return { queue, worker, audience: null };
  }
  if (!audience || !federationAudience.test(audience) || (process.env.INVITE_EMAIL_CALLBACK_TOKEN?.length ?? 0) < 32) return null;
  return { queue, worker, audience };
}

export const isInviteEmailConfigured = () => emailQueue() !== null;

async function queueAccessToken(audience: string | null) {
  const scopes = ["https://www.googleapis.com/auth/cloud-platform"];
  if (!audience) return new GoogleAuth({ scopes }).getAccessToken();
  const client = new IdentityPoolClient({
    type: "external_account", audience, scopes,
    subject_token_type: "urn:ietf:params:oauth:token-type:jwt",
    token_url: "https://sts.googleapis.com/v1/token",
    subject_token_supplier: { getSubjectToken: () => getVercelOidcToken() },
  });
  return (await client.getAccessToken()).token;
}

export async function enqueueWorkspaceInviteEmail(id: string) {
  const config = emailQueue();
  if (!config) throw new Error("Invite email queue is unavailable");
  const accessToken = await queueAccessToken(config.audience).catch(() => null);
  if (!accessToken) {
    // Never log token exchange exceptions. They may include the subject token.
    console.error("Invitation queue authentication failed", config.audience ? "Vercel OIDC" : "local ADC");
    throw new Error("Invite email queue authentication failed");
  }

  const response = await fetch(`https://cloudtasks.googleapis.com/v2/${config.queue}/tasks`, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(5_000),
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
    body: JSON.stringify({ task: {
      name: `${config.queue}/tasks/invite-${id}`,
      dispatchDeadline: "30s",
      httpRequest: {
        httpMethod: "POST", url: config.worker + "/internal/workspace-invitations",
        headers: { "Content-Type": "application/json" },
        body: Buffer.from(JSON.stringify({ deliveryId: id })).toString("base64"),
      },
    } }),
  }).catch(() => {
    console.error("Invitation CreateTask request failed before receiving a response");
    throw new Error("Invite email enqueue failed");
  });
  if (!response.ok && response.status !== 409) {
    // The response can include project and principal identifiers. Keep only
    // known permission names and machine-readable Google error codes.
    const error = await response.text().catch(() => "");
    const permission = error.match(/\b(?:iam\.serviceAccounts\.actAs|cloudtasks\.tasks\.create|serviceusage\.services\.use|cloudtasks\.tasks\.fullView)\b/)?.[0];
    const reason = error.match(/"reason"\s*:\s*"([A-Z_]{1,64})"/)?.[1];
    console.error("Invitation CreateTask rejected", response.status, permission ?? "unknown permission", reason ?? "unknown reason");
    throw new Error("Invite email enqueue failed");
  }
  await response.body?.cancel();
}
