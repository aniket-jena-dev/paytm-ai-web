import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { calls } from "@/db/schema";
import { callback, twilioConfig, validCallback } from "@/features/campaigns/twilio";
import { readBody } from "@/features/voice/server";

const terminal = z.enum(["completed", "failed", "busy", "no-answer", "canceled"]);

export async function POST(request: Request, { params }: { params: Promise<{ id: string; event: string }> }) {
  const config = twilioConfig();
  const { id, event } = await params;
  if (!config || !z.uuid().safeParse(id).success || (event !== "response" && event !== "status")) {
    return new Response(null, { status: 404 });
  }
  const body = await readBody(request, 16384);
  const form = new URLSearchParams(body?.toString("utf8"));
  const sid = form.get("CallSid") ?? "";
  if (!/^CA[0-9a-f]{32}$/i.test(sid) || !validCallback(config, callback(config, id, event),
    request.headers.get("x-twilio-signature") ?? "", form)) return new Response(null, { status: 403 });

  const confirmed = event === "response" && form.get("Digits") === "1";
  const found = await db.transaction(async tx => {
    const scope = and(eq(calls.id, id), eq(calls.kind, "ivr_test"), eq(calls.campaignId, config.TWILIO_TEST_CAMPAIGN_ID));
    const [call] = await tx.select({ organization: calls.organizationId, sid: calls.externalCallId,
      outcome: calls.outcome, ended: calls.endedAt }).from(calls).where(scope).for("update");
    if (!call || (call.sid && call.sid !== sid)) return false;
    const target = and(scope, eq(calls.organizationId, call.organization));
    if (confirmed) {
      await tx.update(calls).set({ externalCallId: sid, outcome: "IVR confirmed" }).where(target);
    } else if (event === "status" && !call.ended) {
      const status = terminal.safeParse(form.get("CallStatus")).data;
      if (!status) return false;
      const duration = form.get("CallDuration") ?? "";
      await tx.update(calls).set({ externalCallId: sid, endedAt: new Date(),
        duration: /^\d{1,4}$/.test(duration) ? Number(duration) : null,
        status: status === "completed" ? "completed" : status === "canceled" ? "cancelled" : "failed",
        outcome: call.outcome === "IVR confirmed" ? call.outcome : "IVR · " + status,
      }).where(target);
    }
    return true;
  });
  if (!found) return new Response(null, { status: 404 });
  if (event === "status") return new Response(null, { status: 204 });
  return new Response("<Response><Say>" + (confirmed ? "Test confirmed." : "Test ended.") + "</Say><Hangup/></Response>",
    { headers: { "content-type": "text/xml" } });
}
