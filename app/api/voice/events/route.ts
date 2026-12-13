import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { calls, webhookEvents } from "@/db/schema";
import { captureRequested, transcriptRequested } from "@/features/voice/call-records";
import { browserRecordingKey, isTerminal, voiceEvent } from "@/features/voice/contract";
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
  if (event.type === "artifacts" && (
    (!event.transcript && !event.recordingObjectKey && !event.recordingFailed) ||
    ((event.part !== undefined || event.parts !== undefined) &&
      (!event.transcript || event.part === undefined || !event.parts || event.part >= event.parts)) ||
    (event.recordingObjectKey && event.recordingObjectKey !== browserRecordingKey(event.callId))
  )) return problem("Invalid call artifacts.", 400);
  const at = new Date(event.occurredAt);
  if (at.getTime() > Date.now() + 300_000) return problem("Invalid event time.", 400);

  const processed = await db.transaction(async (tx) => {
    const where = and(eq(calls.id, event.callId), eq(calls.kind, "browser_test"));
    const [call] = await tx.select({
      id: calls.id, organizationId: calls.organizationId, status: calls.status, startedAt: calls.startedAt,
      extracted: calls.extractedData, transcript: calls.transcript, recordingObjectKey: calls.recordingObjectKey, captureRequested, transcriptRequested,
    }).from(calls).where(where).for("update");
    if (!call) return false;

    const [receipt] = await tx.insert(webhookEvents).values({
      organizationId: call.organizationId, provider: "pai_voice_v1", externalEventId: event.id,
      eventType: event.type, payload: { callId: call.id, occurredAt: event.occurredAt },
      status: "processed", processedAt: new Date(),
    }).onConflictDoNothing().returning({ id: webhookEvents.id });

    if (!receipt) return true;
    if (event.type === "artifacts") {
      if (!call.captureRequested && !call.transcriptRequested) return true;
      const data = { ...(call.extracted as Record<string, unknown> | null) };
      let transcript = call.transcript;
      if (event.recordingFailed && call.captureRequested) data.recordingFailed = true;
      if (event.transcript && !transcript) {
        if (event.part === undefined || !event.parts) transcript = event.transcript;
        else {
          // Hold incomplete parts only on the locked call. Receipts contain no speech.
          if (data.parts && data.parts !== event.parts) return false;
          const pieces = (data.pieces ?? {}) as Record<number, typeof event.transcript>;
          pieces[event.part] ??= event.transcript;
          if (Object.keys(pieces).length === event.parts) {
            transcript = Object.values(pieces).flat();
            delete data.pieces;
            delete data.parts;
          } else Object.assign(data, { pieces, parts: event.parts });
        }
      }
      await tx.update(calls).set({
        extractedData: data, transcript,
        recordingObjectKey: call.captureRequested ? call.recordingObjectKey ?? event.recordingObjectKey : undefined,
      }).where(where);
      return true;
    }
    if (isTerminal(call.status)) return true;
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
