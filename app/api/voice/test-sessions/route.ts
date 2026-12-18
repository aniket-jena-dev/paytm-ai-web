import { and, eq, notInArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { agents, calls } from "@/db/schema";
import { notifyWorkspace } from "@/features/notifications/server";
import { resolvePrompt, runtimeValues } from "@/features/voice/runtime";
import { findAgent, savedConfig, stillAdmin } from "@/features/voice/agents";
import { terminalStatuses, voiceConnection, voiceRehearsal } from "@/features/voice/contract";
import { problem, readBody, readJson, sameOrigin, voiceAdmin, voiceService } from "@/features/voice/server";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return problem("Open PAI at its configured address before starting a browser call.", 403);
  const workspace = await voiceAdmin();
  if (!workspace) return problem("Workspace owner or admin access required.", 403);
  const input = z.strictObject({
    agentId: z.uuid(), draftVersion: z.iso.datetime(), rehearsal: voiceRehearsal.optional(), capture: z.literal(true).optional(),
    transcriptOnly: z.literal(true).optional(), variables: runtimeValues.optional(),
  }).refine(({ capture, transcriptOnly }) => !(capture && transcriptOnly)).safeParse(await readJson(request, 16 * 1024));
  if (!input.success) return problem("Invalid agent or conversation topic.", 400);
  const agent = await findAgent(workspace.id, input.data.agentId);
  if (!agent) return problem("Agent not found.", 404);
  const config = savedConfig(agent);
  if (!config.success) return problem("Save a complete draft before testing.", 409);
  const prompt = resolvePrompt(config.data, input.data.rehearsal, input.data.variables ?? {});
  if (!prompt) return problem("Check the saved prompt and supply a sample value for every runtime variable.", 422);
  const snapshot = { ...config.data, systemPrompt: prompt };
  if (input.data.rehearsal === "hindi_gold" && !["en-hi", "hi-IN"].includes(config.data.language)) {
    return problem("Choose a Hindi or English–Hindi voice preset for this conversation.", 409);
  }
  const service = voiceService();
  if (!service) return problem("Voice service is not configured.", 503);

  const call = await db.transaction(async tx => {
    if (!await stillAdmin(tx, workspace)) return;
    const [current] = await tx.select({ version: agents.updatedAt }).from(agents)
      .where(and(eq(agents.id, agent.id), eq(agents.organizationId, workspace.id))).for("share");
    if (current?.version.toISOString() !== input.data.draftVersion ||
        agent.updatedAt.toISOString() !== input.data.draftVersion) return;
    const [created] = await tx.insert(calls).values({
    organizationId: workspace.id, agentId: agent.id, kind: "browser_test", direction: "browser",
    status: "connecting", testConfiguration: snapshot, testExpiresAt: new Date(Date.now() + 15 * 60_000),
    extractedData: input.data.capture ? { captureRequested: true } :
      input.data.transcriptOnly ? { transcriptRequested: true } : undefined,
    }).returning({ id: calls.id });
    return created;
  });
  if (!call) return problem("Draft changed or unavailable. Reload before testing.", 409);

  try {
    const response = await fetch(new URL("/v1/test-sessions", service.url), {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(8_000),
      headers: { authorization: "Bearer " + service.token, "content-type": "application/json" },
      body: JSON.stringify({
        version: 1, callId: call.id, agent: snapshot, eventUrl: service.eventUrl, rehearsal: input.data.rehearsal,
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

async function failProvisioning(callId: string, outcome: string) {
  const [failed] = await db.update(calls).set({ status: "failed", endedAt: new Date(), outcome })
    .where(and(eq(calls.id, callId), eq(calls.status, "connecting"))).returning({ organizationId: calls.organizationId });
  if (failed) notifyWorkspace(failed.organizationId, { category: "calls", id: callId, kind: "browser", result: "failed" });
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
  if (service) {
    try {
      await fetch(new URL("/v1/test-sessions/" + call.id, service.url), {
        method: "DELETE", redirect: "error", signal: AbortSignal.timeout(4_000),
        headers: { authorization: "Bearer " + service.token },
      });
    } catch { /* The browser has closed its peer. The service also enforces expiry. */ }
  }
  // A lost DELETE acknowledgement says nothing about the media outcome.
  // The read model expires pending results. Only signed callbacks finalize them.
  await db.update(calls).set({
    status: "ending", testExpiresAt: sql`least(${calls.testExpiresAt}, now() + interval '60 seconds')`,
  }).where(and(where, notInArray(calls.status, [...terminalStatuses])));
  return new Response(null, { status: 204 });
}
