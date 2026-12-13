import "server-only";

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { and, asc, desc, eq, gt, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { pageSize } from "@/lib/directory";
import { calls, leads, leadActivities, invitation, invitationEmail, member, organization, session, user } from "@/db/schema";
import { readPolicy, updatePolicy } from "@/lib/workspace-policy";
import { getServerEnvironment } from "@/lib/env";
import { canManageWorkspaceMember, hasWorkspacePermission, manageableRoles } from "@/lib/workspace-permissions";
import type { SettingsCommand, SettingsResult } from "./validation";

const emailRetryWindow = 15 * 60 * 1000;

function inviteSignature(id: string) {
  return createHmac("sha256", getServerEnvironment().BETTER_AUTH_SECRET)
    .update("pai-workspace-invite:v1:" + id).digest("base64url");
}

function verifyLink(token: string, sign: (id: string) => string) {
  const [id, signature, extra] = token.split(".");
  if (!id || !signature || extra !== undefined ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id) ||
    !/^[\w-]{43}$/.test(signature)) return null;
  return timingSafeEqual(Buffer.from(signature), Buffer.from(sign(id))) ? id : null;
}

function emailSignature(id: string) {
  return createHmac("sha256", getServerEnvironment().BETTER_AUTH_SECRET)
    .update("pai-workspace-email-sign-in:v1:" + id).digest("base64url");
}

export async function readWorkspaceSettings(organizationId: string) {
  const [workspace] = await db.select({ name: organization.name, slug: organization.slug })
    .from(organization).where(eq(organization.id, organizationId));
  return workspace;
}

export async function readWorkspaceTeam(organizationId: string, q: string, role: string, page: number) {
  const [members, invitations] = await Promise.all([
    db.select({ id: member.id, userId: member.userId, role: member.role, name: user.name, email: user.email })
      .from(member).innerJoin(user, eq(member.userId, user.id)).where(and(eq(member.organizationId, organizationId),
        role ? sql`${member.role} = ${role}` : undefined,
        q ? sql`strpos(lower(concat_ws(' ', ${user.name}, ${user.email})), lower(${q})) > 0` : undefined))
      .orderBy(asc(user.name), asc(member.id)).limit(pageSize + 1).offset((page - 1) * pageSize),
    db.select({ id: invitation.id, email: invitation.email, role: invitation.role, expiresAt: invitation.expiresAt,
      queuedAt: invitationEmail.queuedAt, requestedAt: invitationEmail.createdAt, failedAt: invitationEmail.failedAt, failureCode: invitationEmail.failureCode,
      sent: sql<boolean>`${invitationEmail.providerMessageId} is not null`,
    })
      .from(invitation).leftJoin(invitationEmail, eq(invitation.id, invitationEmail.invitationId))
      .where(and(eq(invitation.organizationId, organizationId),
        eq(invitation.status, "pending"), gt(invitation.expiresAt, new Date())))
      .orderBy(desc(invitation.expiresAt)).limit(100),
  ]);
  return { members, invitations: invitations.map((invite) => ({
    ...invite,
    emailStatus: invite.sent ? "sent" as const
      : invite.failedAt || (invite.requestedAt && Date.now() - invite.requestedAt.getTime() >= emailRetryWindow) ? "retry" as const
      : invite.queuedAt ? "queued" as const : "ready" as const,
  })) };
}

export function buildInvitationLink(id: string) {
  const url = new URL("/join", getServerEnvironment().BETTER_AUTH_URL);
  url.hash = id + "." + inviteSignature(id);
  return url.href;
}

export async function readInvitationEmail(id: string) {
  const [delivery] = await db.select({
    workspaceName: invitationEmail.workspaceName, email: invitation.email, role: invitation.role,
    expiresAt: invitation.expiresAt,
  }).from(invitationEmail).innerJoin(invitation, eq(invitationEmail.invitationId, invitation.id)).where(and(
    eq(invitationEmail.id, id), isNull(invitationEmail.providerMessageId), isNull(invitationEmail.failedAt),
    gt(invitationEmail.createdAt, new Date(Date.now() - emailRetryWindow)),
    eq(invitation.status, "pending"), gt(invitation.expiresAt, new Date()),
  ));
  if (!delivery?.role || delivery.role === "owner") return null;
  const url = new URL("/join/email", getServerEnvironment().BETTER_AUTH_URL);
  url.hash = id + "." + emailSignature(id);
  return { ...delivery, inviteUrl: url.href };
}

export async function finishInvitationEmail(id: string, providerMessageId: string | null, failureCode?: string) {
  await db.update(invitationEmail).set(providerMessageId ? { providerMessageId } : { failedAt: new Date(), failureCode: failureCode ?? 'rejected' })
    .where(and(eq(invitationEmail.id, id), isNull(invitationEmail.providerMessageId), isNull(invitationEmail.failedAt)));
}

export async function markInvitationEmailQueued(id: string) {
  await db.update(invitationEmail).set({ queuedAt: new Date() }).where(eq(invitationEmail.id, id));
}

export async function mutateWorkspace(userId: string, command: SettingsCommand): Promise<SettingsResult> {
  return db.transaction(async (tx) => {
    const workspaceId = command.organizationId;
    // All application membership changes use this workspace lock, including acceptance.
    const [workspace] = await tx.select({ id: organization.id, name: organization.name, metadata: organization.metadata }).from(organization)
      .where(eq(organization.id, workspaceId)).for("update");
    if (!workspace) return { error: "Workspace unavailable." };

    const [actor] = await tx.select({ role: member.role }).from(member)
      .where(and(eq(member.organizationId, workspaceId), eq(member.userId, userId)));
    const permission = command.operation === "rename" || command.operation === "policy" ? "workspace:manage" : "team:manage";
    if (!actor || !hasWorkspacePermission(actor.role, permission)) return { error: "You do not have permission to change this workspace." };

    if (command.operation === "policy") {
      if (actor.role !== "owner") return { error: "Only workspace owners can change access policies." };
      const metadata = updatePolicy(workspace.metadata, command.expected, command.policy);
      if (!metadata) return { error: "Another owner changed these settings. Refresh to review their changes." };
      await tx.update(organization).set({ metadata }).where(eq(organization.id, workspaceId));
      if (!command.policy.recordingLinks) {
        await tx.update(calls).set({ shareDigest: null, shareExpiresAt: null })
          .where(and(eq(calls.organizationId, workspaceId), isNotNull(calls.shareDigest)));
      }
      return { message: "Workspace controls saved." };
    }

    if (command.operation === "rename") {
      await tx.update(organization).set({ name: command.name }).where(eq(organization.id, workspaceId));
      return { message: "Workspace settings saved." };
    }

    const roles = manageableRoles(actor.role);
    if (command.operation === "email") {
      const [target] = await tx.select({ role: invitation.role }).from(invitation)
        .where(and(eq(invitation.id, command.invitationId), eq(invitation.organizationId, workspaceId),
          eq(invitation.status, "pending"), gt(invitation.expiresAt, new Date())));
      if (!target?.role || target.role === "owner" || !roles.includes(target.role)) {
        return { error: "This invitation is unavailable." };
      }
      const [previous] = await tx.select().from(invitationEmail)
        .where(eq(invitationEmail.invitationId, command.invitationId)).for("update");
      if (previous?.providerMessageId) return { message: "The email provider already accepted this invitation." };
      if (previous && !previous.failedAt && Date.now() - previous.createdAt.getTime() < emailRetryWindow) {
        return { deliveryId: previous.id };
      }
      const deliveryId = randomUUID();
      await tx.insert(invitationEmail).values({
        id: deliveryId, invitationId: command.invitationId, workspaceName: workspace.name,
      }).onConflictDoUpdate({
        target: invitationEmail.invitationId,
        set: { id: deliveryId, workspaceName: workspace.name, createdAt: new Date(), queuedAt: null, failedAt: null, failureCode: null },
      });
      return { deliveryId };
    }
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
        expiresAt: new Date(now.getTime() + readPolicy(workspace.metadata).invitationHours * 3_600_000),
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
    // Clear archived leads too. A rejoin must never restore previous assignments.
    await tx.execute(sql`with cleared as (
      update ${leads} set assigned_user_id = null, updated_at = now()
      where organization_id = ${workspaceId} and assigned_user_id = ${target.userId}
      returning organization_id, id
    ) insert into ${leadActivities} (organization_id, lead_id, actor_id, kind, detail)
      select organization_id, id, ${userId}::uuid, 'owner', 'Unassigned (member removed)' from cleared`);
    await tx.delete(member).where(match);
    await tx.update(session).set({ activeOrganizationId: null })
      .where(and(eq(session.userId, target.userId), eq(session.activeOrganizationId, workspaceId)));
    return { message: "Member removed from the workspace." };
  });
}

type InviteIdentity = { id: string; email: string; sessionId: string };
type InviteTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type ResolveInviteIdentity = (email: string, tx: InviteTransaction) =>
  Promise<InviteIdentity | { error: string; requiresPassword?: boolean }>;
const unavailable = { error: "This invitation is expired, revoked, already used, or intended for another email address." };

async function acceptInvitation(
  source: { invitationId: string } | { deliveryId: string },
  resolveIdentity: ResolveInviteIdentity,
): Promise<SettingsResult> {
  return db.transaction(async (tx) => {
    const id = "invitationId" in source ? source.invitationId : await readDeliveryInvitation(tx, source.deliveryId);
    if (!id) return unavailable;
    const [location] = await tx.select({ id: invitation.organizationId }).from(invitation).where(eq(invitation.id, id));
    if (!location) return unavailable;
    const [locked] = await tx.select({ id: organization.id }).from(organization)
      .where(eq(organization.id, location.id)).for("update");
    if (!locked) return unavailable;
    if ("deliveryId" in source && !await readDeliveryInvitation(tx, source.deliveryId)) return unavailable;

    const [requested] = await tx.select({ email: invitation.email, role: invitation.role }).from(invitation)
      .where(and(eq(invitation.id, id), eq(invitation.organizationId, locked.id),
        eq(invitation.status, "pending"), gt(invitation.expiresAt, new Date())));
    if (!requested?.role || requested.role === "owner") return unavailable;

    // Check capacity before issuing a new session. This lock serializes redemption and revocation.
    const count = await tx.$count(member, eq(member.organizationId, locked.id));
    if (count >= 100) {
      const [existing] = await tx.select({ id: member.id }).from(member).innerJoin(user, eq(member.userId, user.id))
        .where(and(eq(member.organizationId, locked.id), eq(user.email, requested.email)));
      if (!existing) return { error: "This workspace has reached its member limit." };
    }
    const identity = await resolveIdentity(requested.email, tx);
    if ("error" in identity) return identity;
    if (requested.email !== identity.email.toLowerCase()) return unavailable;

    const [current] = await tx.select({ id: member.id }).from(member)
      .where(and(eq(member.organizationId, locked.id), eq(member.userId, identity.id)));
    if (!current) {
      await tx.insert(member).values({ organizationId: locked.id, userId: identity.id, role: requested.role });
    }
    await tx.update(invitation).set({ status: "accepted" }).where(eq(invitation.id, id));
    const [active] = await tx.update(session).set({ activeOrganizationId: locked.id })
      .where(and(eq(session.id, identity.sessionId), eq(session.userId, identity.id), gt(session.expiresAt, new Date())))
      .returning({ id: session.id });
    if (!active) throw new Error("The invite session expired");
    return { message: "Workspace joined." };
  });
}

async function readDeliveryInvitation(tx: InviteTransaction, deliveryId: string) {
  const [delivery] = await tx.select({ invitationId: invitationEmail.invitationId }).from(invitationEmail)
    .where(and(eq(invitationEmail.id, deliveryId), isNull(invitationEmail.failedAt)));
  return delivery?.invitationId;
}

export async function joinWorkspace(token: string, identity: InviteIdentity) {
  const invitationId = verifyLink(token, inviteSignature);
  return invitationId ? acceptInvitation({ invitationId }, async () => identity) : unavailable;
}

export async function redeemWorkspaceInviteEmail(token: string, resolveIdentity: ResolveInviteIdentity): Promise<SettingsResult> {
  const deliveryId = verifyLink(token, emailSignature);
  return deliveryId ? acceptInvitation({ deliveryId }, resolveIdentity) : unavailable;
}
