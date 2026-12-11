import { z } from "zod";
import { eq } from "drizzle-orm";
import { user } from "@/db/schema";
import { auth, createPaiAuth } from "@/lib/auth";
import { getServerEnvironment } from "@/lib/env";
import { readJson } from "@/features/voice/server";
import { redeemWorkspaceInviteEmail } from "@/features/settings/data";
import { issueInviteSignInToken } from "@/features/settings/invite-sign-in-token";

const redemption = z.strictObject({
  token: z.string().length(80),
  name: z.string().trim().min(2).max(80).refine((value) => !/[\p{Cc}\p{Cf}]/u.test(value)),
  password: z.string().min(8).max(128).optional(),
});

const credentials = z.object({
  user: z.object({ id: z.uuid(), email: z.email() }),
  session: z.object({ id: z.uuid() }),
});

function result(body: object, status: number, cookies: string[] = []) {
  const headers = new Headers({ "cache-control": "no-store" });
  for (const cookie of cookies) headers.append("set-cookie", cookie);
  return Response.json(body, { status, headers });
}

export async function POST(request: Request) {
  const origin = new URL(getServerEnvironment().BETTER_AUTH_URL).origin;
  if (request.headers.get("origin") !== origin) return result({ error: "Open the invitation at the configured PAI address." }, 403);
  const input = redemption.safeParse(await readJson(request, 2 * 1024));
  if (!input.success) return result({ error: "Open the complete invitation and enter your name." }, 400);
  try {
    const current = await auth.api.getSession({ headers: request.headers });
    let cookies: string[] = [];
    const outcome = await redeemWorkspaceInviteEmail(input.data.token, async (email, tx) => {
      if (current) {
        if (current.user.email.toLowerCase() !== email) {
          return { error: "Sign out of your current account and reopen the email invitation." };
        }
        return { id: current.user.id, email, sessionId: current.session.id };
      }
      const [existing] = await tx.select({ verified: user.emailVerified }).from(user).where(eq(user.email, email));
      if (existing && !existing.verified) {
        return { error: "This address already has an unverified PAI profile. Sign in with your password, then reopen the email invitation." };
      }
      if (!existing && !input.data.password) {
        return { error: "Choose a password so you can sign in again later.", requiresPassword: true };
      }
      const inviteAuth = createPaiAuth(tx);
      const token = await issueInviteSignInToken(() => inviteAuth.api.signInMagicLink({
        headers: request.headers, body: { email, name: input.data.name },
      }));
      const verified = await inviteAuth.api.magicLinkVerify({ headers: request.headers, query: { token }, asResponse: true });
      if (!verified.ok) throw new Error("Invite sign-in failed");
      const identity = credentials.parse(await verified.json());
      cookies = verified.headers.getSetCookie();
      if (!cookies.length) throw new Error("Invite sign-in cookie was unavailable");
      if (!existing && input.data.password) {
        const signedIn = new Headers(request.headers);
        signedIn.set("cookie", cookies.map((value) => value.split(";", 1)[0]).join("; "));
        await inviteAuth.api.setPassword({ headers: signedIn, body: { newPassword: input.data.password } });
      }
      return { id: identity.user.id, email: identity.user.email, sessionId: identity.session.id };
    });
    if (outcome.error) return result({ error: outcome.error, requiresPassword: outcome.requiresPassword }, 409);
    return result({ ok: true }, 200, cookies);
  } catch {
    return result({ error: "The invitation could not be accepted. Try again." }, 503);
  }
}
