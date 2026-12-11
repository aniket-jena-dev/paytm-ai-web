import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { and, asc, desc, eq, gt, sql } from "drizzle-orm";
import { db } from "@/db";
import { invitation, member, organization, session, user } from "@/db/schema";
import { getServerEnvironment } from "@/lib/env";
import { canManageWorkspaceMember, hasWorkspacePermission, manageableRoles } from "@/lib/workspace-permissions";
import type { SettingsCommand, SettingsResult } from "./validation";

const invitationLifetime = 48 * 60 * 60 * 1000;

function inviteSignature(id: string) {
  return createHmac("sha256", getServerEnvironment().BETTER_AUTH_SECRET)
    .update("pai-workspace-invite:v1:" + id).digest("base64url");
}

function validInvitationToken(token: string) {
  const [id, signature, extra] = token.split(".");
  if (!id || !signature || extra !== undefined ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id) ||
    !/^[\w-]{43}$/.test(signature)) return null;
  return timingSafeEqual(Buffer.from(signature), Buffer.from(inviteSignature(id))) ? id : null;
}

export async function readWorkspaceSettings(organizationId: string) {
  const [workspace] = await db.select({ name: organization.name, slug: organization.slug })
    .from(organization).where(eq(organization.id, organizationId));
  return workspace;
}

export async function readWorkspaceTeam(organizationId: string) {
  const [members, invitations] = await Promise.all([
    db.select({ id: member.id, userId: member.userId, role: member.role, name: user.name, email: user.email })
      .from(member).innerJoin(user, eq(member.userId, user.id)).where(eq(member.organizationId, organizationId))
      .orderBy(asc(user.name)).limit(100),
    db.select({ id: invitation.id, email: invitation.email, role: invitation.role, expiresAt: invitation.expiresAt })
      .from(invitation).where(and(eq(invitation.organizationId, organizationId),
        eq(invitation.status, "pending"), gt(invitation.expiresAt, new Date())))
      .orderBy(desc(invitation.expiresAt)).limit(100),
  ]);
  return { members, invitations };
}

export function buildInvitationLink(id: string) {
  const url = new URL("/join", getServerEnvironment().BETTER_AUTH_URL);
  url.hash = id + "." + inviteSignature(id);
  return url.href;
}

export async function mutateWorkspace(userId: string, command: SettingsCommand): Promise<SettingsResult> {
  return db.transaction(async (tx) => {
    const workspaceId = command.organizationId;
    // All application membership changes use this workspace lock, including acceptance.
    const [workspace] = await tx.select({ id: organization.id }).from(organization)
      .where(eq(organization.id, workspaceId)).for("update");
    if (!workspace) return { error: "Workspace unavailable." };

    const [actor] = await tx.select({ role: member.role }).from(member)
      .where(and(eq(member.organizationId, workspaceId), eq(member.userId, userId)));
    const permission = command.operation === "rename" ? "workspace:manage" : "team:manage";
    if (!actor || !hasWorkspacePermission(actor.role, permission)) return { error: "You do not have permission to change this workspace." };

    if (command.operation === "rename") {
      await tx.update(organization).set({ name: command.name }).where(eq(organization.id, workspaceId));
      return { message: "Workspace settings saved." };
    }

    const roles = manageableRoles(actor.role);
    if (command.operation === "invite") {
      if (!roles.includes(command.role)) return { error: "You cannot invite someone with this role." };
      const now = new Date();
      const [alreadyMember] = await tx.select({ id: member.id }).from(member).innerJoin(user, eq(user.id, member.userId))
        .where(and(eq(member.organizationId, workspaceId), eq(sql`lower(${user.email})`, command.email)));
      if (alreadyMember) return { error: "This account already belongs to the workspace." };
      const [pending] = await tx.select({ id: invitation.id }).from(invitation)
        .where(and(eq(invitation.organizationId, workspaceId), eq(invitation.email, command.email),
          eq(invitation.status, "pending"), gt(invitation.expiresAt, now)));
      if (pending) return { error: "An invitation for this address is already pending. Copy it from the invitation list." };
      const pendingInvitations = await tx.$count(invitation, and(eq(invitation.organizationId, workspaceId),
        eq(invitation.status, "pending"), gt(invitation.expiresAt, now)));
      if (pendingInvitations >= 100) return { error: "Revoke an existing invitation before creating another." };
      await tx.insert(invitation).values({
        organizationId: workspaceId, inviterId: userId, email: command.email, role: command.role,
        expiresAt: new Date(now.getTime() + invitationLifetime),
      });
      return { message: "Invitation created. Copy the link to share it privately." };
    }

    if (command.operation === "revoke") {
      const match = and(eq(invitation.organizationId, workspaceId), eq(invitation.id, command.invitationId),
        eq(invitation.status, "pending"));
      const [target] = await tx.select({ role: invitation.role }).from(invitation).where(match);
      if (!target?.role || !roles.includes(target.role)) return { error: "This invitation is unavailable." };
      await tx.update(invitation).set({ status: "canceled" }).where(match);
      return { message: "Invitation revoked." };
    }

    const match = and(eq(member.organizationId, workspaceId), eq(member.id, command.memberId));
    const [target] = await tx.select({ userId: member.userId, role: member.role }).from(member).where(match);
    if (!target || !canManageWorkspaceMember({ userId, role: actor.role }, target)) {
      return { error: "You cannot manage this team member." };
    }
    if (command.operation === "role" && !roles.includes(command.role)) {
      return { error: "You cannot assign this role." };
    }
    if (target.role === "owner" && (command.operation === "remove" || command.role !== "owner")) {
      const owners = await tx.$count(member, and(eq(member.organizationId, workspaceId), eq(member.role, "owner")));
      if (owners < 2) return { error: "A workspace must keep an owner." };
    }

    if (command.operation === "role") {
      await tx.update(member).set({ role: command.role }).where(match);
      return { message: "Workspace role updated." };
    }
    await tx.delete(member).where(match);
    await tx.update(session).set({ activeOrganizationId: null })
      .where(and(eq(session.userId, target.userId), eq(session.activeOrganizationId, workspaceId)));
    return { message: "Member removed from the workspace." };
  });
}

export async function joinWorkspace(token: string, identity: { id: string; email: string; sessionId: string }): Promise<SettingsResult> {
  const id = validInvitationToken(token);
  const unavailable = { error: "This invitation is expired, revoked, or intended for another email address." };
  if (!id) return unavailable;

  return db.transaction(async (tx) => {
    const [location] = await tx.select({ id: invitation.organizationId }).from(invitation).where(eq(invitation.id, id));
    if (!location) return unavailable;
    const [locked] = await tx.select({ id: organization.id }).from(organization)
      .where(eq(organization.id, location.id)).for("update");
    if (!locked) return unavailable;

    const [requested] = await tx.select({ email: invitation.email, role: invitation.role }).from(invitation)
      .where(and(eq(invitation.id, id), eq(invitation.organizationId, locked.id),
        eq(invitation.status, "pending"), gt(invitation.expiresAt, new Date())));
    if (!requested?.role || requested.role === "owner" || requested.email !== identity.email.toLowerCase()) return unavailable;

    const [current] = await tx.select({ id: member.id }).from(member)
      .where(and(eq(member.organizationId, locked.id), eq(member.userId, identity.id)));
    if (!current) {
      const count = await tx.$count(member, eq(member.organizationId, locked.id));
      if (count >= 100) return { error: "This workspace has reached its member limit." };
      await tx.insert(member).values({ organizationId: locked.id, userId: identity.id, role: requested.role });
    }
    await tx.update(invitation).set({ status: "accepted" }).where(eq(invitation.id, id));
    await tx.update(session).set({ activeOrganizationId: locked.id })
      .where(and(eq(session.id, identity.sessionId), eq(session.userId, identity.id)));
    return { message: "Workspace joined." };
  });
}
