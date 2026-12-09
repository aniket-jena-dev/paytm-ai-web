import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { calls, webhookEvents } from "@/db/schema";
import { isTerminal, voiceEvent } from "@/features/voice/contract";
import { problem, readBody } from "@/features/voice/server";

export async function POST(request: Request) {
  const secret = process.env.VOICE_WEBHOOK_SECRET;
  const timestamp = request.headers.get("x-pai-timestamp") ?? "";
  const signature = request.headers.get("x-pai-signature") ?? "";
  if (!secret || secret.length < 32 || !/^\d{10}$/.test(timestamp) ||
    Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > 300 ||
    !/^sha256=[0-9a-f]{64}$/.test(signature)) return problem("Invalid signature.", 401);
  const raw = await readBody(request, 64 * 1024);
  if (!raw) return problem("Invalid event body.", 400);
  const expected = createHmac("sha256", secret).update(timestamp + ".").update(raw).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature.slice(7), "hex"))) return problem("Invalid signature.", 401);
  let json: unknown;
  try { json = JSON.parse(raw.toString("utf8")); }
  catch { return problem("Invalid JSON.", 400); }
  const result = voiceEvent.safeParse(json);
  if (!result.success) return problem("Invalid voice event.", 400);
  const event = result.data;
  const at = new Date(event.occurredAt);
  if (at.getTime() > Date.now() + 300_000) return problem("Invalid event time.", 400);

  const processed = await db.transaction(async (tx) => {
    const where = and(eq(calls.id, event.callId), eq(calls.kind, "browser_test"));
    const [call] = await tx.select().from(calls).where(where).for("update");
    if (!call) return false;

    const [receipt] = await tx.insert(webhookEvents).values({
      organizationId: call.organizationId, provider: "pai_voice_v1", externalEventId: event.id,
      eventType: event.type, payload: { callId: call.id, occurredAt: event.occurredAt },
      status: "processed", processedAt: new Date(),
    }).onConflictDoNothing().returning({ id: webhookEvents.id });

    if (!receipt || isTerminal(call.status)) return true;
    if (event.type === "connected") {
      if (call.status === "connecting") await tx.update(calls).set({ status: "connected", startedAt: at }).where(where);
    } else {
      await tx.update(calls).set({
        status: event.type, endedAt: call.startedAt && at < call.startedAt ? call.startedAt : at,
        duration: event.durationSeconds ?? null, outcome: event.outcome ?? null,
      }).where(where);
    }
    return true;
  });
  return processed ? Response.json({ received: true }) : problem("Test session not found.", 404);
}
