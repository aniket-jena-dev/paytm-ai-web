import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";

const inviteSignInContext = new AsyncLocalStorage<{ token?: string }>();

export async function issueInviteSignInToken(issue: () => Promise<unknown>) {
  return inviteSignInContext.run({}, async () => {
    const context = inviteSignInContext.getStore();
    await issue();
    if (!context?.token) throw new Error("Invite sign-in token was unavailable");
    return context.token;
  });
}

export async function captureInviteSignInToken({ token }: { token: string }) {
  const context = inviteSignInContext.getStore();
  if (!context) throw new Error("Invite sign-in is only available during redemption");
  context.token = token;
}
