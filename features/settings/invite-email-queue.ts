import "server-only";

import { z } from "zod";

const queuePath = /^projects\/[a-z0-9-]+\/locations\/[a-z0-9-]+\/queues\/[a-zA-Z0-9_-]+$/;
const federationAudience = /^\/\/iam\.googleapis\.com\/projects\/\d+\/locations\/global\/workloadIdentityPools\/[a-z0-9-]+\/providers\/[a-z0-9-]+$/;
const cloudRunOrigin = /^https:\/\/[a-z0-9.-]+\.run\.app$/;

function emailQueue() {
  const { INVITE_EMAIL_QUEUE: queue, INVITE_EMAIL_WORKER_URL: worker, INVITE_EMAIL_GCP_AUDIENCE: audience } = process.env;
  if (!queue || !queuePath.test(queue) || !worker || !cloudRunOrigin.test(worker) || !audience || !federationAudience.test(audience) ||
    (process.env.INVITE_EMAIL_CALLBACK_TOKEN?.length ?? 0) < 32) return null;
  return { queue, worker, audience };
}

export const isInviteEmailConfigured = () => emailQueue() !== null;

export async function enqueueWorkspaceInviteEmail(id: string, requestHeaders: Headers) {
  const config = emailQueue();
  const identityToken = requestHeaders.get("x-vercel-oidc-token") || process.env.VERCEL_OIDC_TOKEN;
  if (!config || !identityToken) throw new Error("Invite email queue is unavailable");

  const exchange = await fetch("https://sts.googleapis.com/v1/token", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(5_000),
    body: new URLSearchParams({
      audience: config.audience, grant_type: "urn:ietf:params:oauth:grant-type:token-exchange",
      requested_token_type: "urn:ietf:params:oauth:token-type:access_token",
      scope: "https://www.googleapis.com/auth/cloud-platform",
      subject_token_type: "urn:ietf:params:oauth:token-type:jwt", subject_token: identityToken,
    }),
  });
  if (!exchange.ok) throw new Error("Invite email queue authentication failed");
  const { access_token } = z.object({ access_token: z.string().min(1) }).parse(await exchange.json());

  const response = await fetch(`https://cloudtasks.googleapis.com/v2/${config.queue}/tasks`, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(5_000),
    headers: { authorization: `Bearer ${access_token}`, "content-type": "application/json" },
    body: JSON.stringify({ task: {
      name: `${config.queue}/tasks/invite-${id}`,
      dispatchDeadline: "30s",
      httpRequest: {
        httpMethod: "POST", url: config.worker + "/internal/workspace-invitations",
        headers: { "Content-Type": "application/json" },
        body: Buffer.from(JSON.stringify({ deliveryId: id })).toString("base64"),
      },
    } }),
  });
  if (!response.ok && response.status !== 409) throw new Error("Invite email enqueue failed");
  await response.body?.cancel();
}
