"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getAuthorizedWorkspace } from "@/lib/authorization";
import { auth } from "@/lib/auth";
import { joinWorkspace, mutateWorkspace } from "./data";
import { settingsCommand, type SettingsResult } from "./validation";

export async function editWorkspace(input: unknown): Promise<SettingsResult> {
  const result = settingsCommand.safeParse(input);
  if (!result.success) return { error: result.error.issues[0]?.message ?? "Check the settings and try again." };

  const command = result.data;
  const permission = command.operation === "rename" ? "workspace:manage" : "team:manage";
  const access = await getAuthorizedWorkspace(permission);
  if (!access || command.organizationId !== access.organizationId) {
    return { error: "You do not have permission to change this workspace." };
  }

  try {
    const outcome = await mutateWorkspace(access.user.id, command);
    if (outcome.message) revalidatePath(command.operation === "rename" ? "/settings" : "/members");
    return outcome;
  } catch {
    return { error: "The workspace change could not be saved. Try again." };
  }
}

export async function acceptWorkspaceInvitation(token: string): Promise<SettingsResult> {
  if (typeof token !== "string" || token.length !== 80) return { error: "Open the complete invitation link." };
  try {
    const current = await auth.api.getSession({ headers: await headers() });
    if (!current) return { error: "Sign in with the email address the invitation was sent to, then try again." };
    return await joinWorkspace(token, {
      id: current.user.id, email: current.user.email, sessionId: current.session.id,
    });
  } catch {
    return { error: "The invitation could not be accepted. Try again." };
  }
}
