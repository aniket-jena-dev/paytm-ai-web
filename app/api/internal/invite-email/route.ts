import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { finishInvitationEmail, readInvitationEmail } from "@/features/settings/data";
import { enqueueWorkspaceInviteEmail } from "@/features/settings/invite-email-queue";
import { readJson } from "@/features/voice/server";

const command = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("probe") }),
  z.strictObject({ action: z.literal("prepare"), deliveryId: z.uuid() }),
  z.strictObject({ action: z.literal("finish"), deliveryId: z.uuid(), messageId: z.uuid().nullable(), failureCode: z.enum(["test_sender", "sender", "rejected"]).optional() }),
]);
const noStore = { "cache-control": "no-store" };

export async function POST(request: Request) {
  const secret = process.env.INVITE_EMAIL_CALLBACK_TOKEN;
  const supplied = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret ?? ""}`);
  if (!secret || secret.length < 32 || supplied.length !== expected.length || !timingSafeEqual(expected, supplied)) {
    return new Response(null, { status: 401, headers: noStore });
  }
  const input = command.safeParse(await readJson(request, 2048));
  if (!input.success) return new Response(null, { status: 400, headers: noStore });
  try {
    if (input.data.action === "probe") {
      // Exercise production federation with a fresh ID that has no invitation.
      // The worker's prepare callback will return 204 without contacting Resend.
      await enqueueWorkspaceInviteEmail(crypto.randomUUID());
      return new Response(null, { status: 202, headers: noStore });
    }
    if (input.data.action === "prepare") {
      const job = await readInvitationEmail(input.data.deliveryId);
      return job ? Response.json(job, { headers: noStore }) : new Response(null, { status: 204, headers: noStore });
    }
    await finishInvitationEmail(input.data.deliveryId, input.data.messageId, input.data.failureCode);
    return new Response(null, { status: 204, headers: noStore });
  } catch {
    return new Response(null, { status: 503, headers: noStore });
  }
}
