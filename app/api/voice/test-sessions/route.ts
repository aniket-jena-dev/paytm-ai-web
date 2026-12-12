import { and, eq, notInArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { calls } from "@/db/schema";
import { findAgent, savedConfig } from "@/features/voice/agents";
import { terminalStatuses, voiceConnection, voiceRehearsal } from "@/features/voice/contract";
import { problem, readBody, readJson, sameOrigin, voiceAdmin, voiceService } from "@/features/voice/server";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return problem("Open PAI at its configured address before starting a browser test.", 403);
  const workspace = await voiceAdmin();
  if (!workspace) return problem("Workspace owner or admin access required.", 403);
  const input = z.strictObject({
    agentId: z.uuid(), rehearsal: voiceRehearsal.optional(), capture: z.literal(true).optional(),
    transcriptOnly: z.literal(true).optional(),
  }).refine(({ capture, transcriptOnly }) => !(capture && transcriptOnly)).safeParse(await readJson(request));
  if (!input.success) return problem("Invalid agent or rehearsal.", 400);
  const agent = await findAgent(workspace.id, input.data.agentId);
  if (!agent) return problem("Agent not found.", 404);
  const config = savedConfig(agent);
  if (!config.success) return problem("Save a complete draft before testing.", 409);
  if (input.data.rehearsal === "hindi_gold" && !["en-hi", "hi-IN"].includes(config.data.language)) {
    return problem("Choose a Hindi or English–Hindi voice preset for this rehearsal.", 409);
  }
  const service = voiceService();
  if (!service) return problem("Voice service is not configured.", 503);

  const [call] = await db.insert(calls).values({
    organizationId: workspace.id, agentId: agent.id, kind: "browser_test", direction: "browser",
    status: "connecting", testConfiguration: config.data, testExpiresAt: new Date(Date.now() + 15 * 60_000),
    extractedData: input.data.capture ? { captureRequested: true } :
      input.data.transcriptOnly ? { transcriptRequested: true } : undefined,
  }).returning({ id: calls.id });

  try {
    const response = await fetch(new URL("/v1/test-sessions", service.url), {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(8_000),
      headers: { authorization: "Bearer " + service.token, "content-type": "application/json" },
      body: JSON.stringify({
        version: 1, callId: call.id, agent: config.data, eventUrl: service.eventUrl, rehearsal: input.data.rehearsal,
        capture: input.data.capture, transcriptOnly: input.data.transcriptOnly,
      }),
    });
    if (response.status === 422) {
      const message = "The voice service rejected the saved configuration. Check the language, models, and voice presets.";
      await failProvisioning(call.id, "Voice service rejected the agent configuration");
      return problem(message, 409);
    }
    if (response.status === 401) {
      const message = "The voice service rejected PAI’s credentials. Check that both services use the same voice service token.";
      await failProvisioning(call.id, "Voice service rejected PAI credentials");
      return problem(message, 502);
    }
    if (response.status === 503) {
      await failProvisioning(call.id, "Voice service is temporarily unavailable");
      return problem("The voice service is busy or unavailable. Try again shortly.", 503);
    }
    if (!response.ok) throw new Error("Provisioning rejected");
    const body = await readBody(response, 32 * 1024);
    const connection = voiceConnection.parse(body && JSON.parse(body.toString("utf8")));
    const offer = new URL(connection.offerUrl);
    const ttl = Date.parse(connection.expiresAt) - Date.now();
    if (offer.origin !== service.url.origin || offer.username || offer.password || offer.hash || ttl <= 0 || ttl > 300_000) {
      throw new Error("Invalid connection");
    }
    return Response.json({ callId: call.id, ...connection }, { headers: { "cache-control": "no-store" } });
  } catch {
    await failProvisioning(call.id, "Voice session could not be started");
    return problem("The voice service did not start the test. Try again.", 502);
  }
}

function failProvisioning(callId: string, outcome: string) {
  return db.update(calls).set({ status: "failed", endedAt: new Date(), outcome })
    .where(and(eq(calls.id, callId), eq(calls.status, "connecting")));
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return problem("Invalid request origin.", 403);
  const workspace = await voiceAdmin();
  if (!workspace) return problem("Workspace owner or admin access required.", 403);
  const input = z.strictObject({ callId: z.uuid(), reason: z.enum(["ended", "connection_failed"]) })
    .safeParse(await readJson(request));
  if (!input.success) return problem("Invalid test session.", 400);

  const where = and(eq(calls.id, input.data.callId), eq(calls.organizationId, workspace.id), eq(calls.kind, "browser_test"));
  const [call] = await db.select({ id: calls.id, status: calls.status }).from(calls).where(where);
  if (!call) return problem("Test session not found.", 404);
  const service = voiceService();
  if (terminalStatuses.some((status) => status === call.status)) return new Response(null, { status: 204 });
  let acknowledged = false;
  if (service) {
    try {
      const response = await fetch(new URL("/v1/test-sessions/" + call.id, service.url), {
        method: "DELETE", redirect: "error", signal: AbortSignal.timeout(4_000),
        headers: { authorization: "Bearer " + service.token },
      });
      acknowledged = response.ok;
    } catch { /* The browser has closed its peer. The service also enforces expiry. */ }
  }
  const failed = input.data.reason === "connection_failed";
  const awaitingCompletion = sql`${acknowledged && !failed} and ${calls.status} in ('connected', 'ending')`;
  await db.update(calls).set({
    status: sql`case when ${awaitingCompletion} then 'ending' else ${failed ? "failed" : "cancelled"} end`,
    endedAt: sql`case when ${awaitingCompletion} then null else now() end`,
    testExpiresAt: sql`case when ${awaitingCompletion} then least(${calls.testExpiresAt}, now() + interval '30 seconds') else ${calls.testExpiresAt} end`,
    outcome: sql`case when ${awaitingCompletion} then null else ${failed ? "Browser connection failed" : "Operator ended the test"} end`,
  }).where(and(where, notInArray(calls.status, [...terminalStatuses])));
  return new Response(null, { status: 204 });
}
