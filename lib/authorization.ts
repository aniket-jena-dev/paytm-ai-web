import "server-only";

import { cache } from "react";
import { asc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { member, organization } from "@/db/schema";
import type { WorkspacePermission } from "@/lib/workspace-permissions";
import { canAccess, readPolicy } from "@/lib/workspace-policy";

async function readWorkspaceAccess() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;

  const memberships = await db.select({
    id: organization.id,
    name: organization.name,
    metadata: organization.metadata,
    role: member.role,
  }).from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .where(eq(member.userId, session.user.id))
    .orderBy(asc(organization.name));

  const active = memberships.find(({ id }) => id === session.session.activeOrganizationId);
  return {
    user: session.user,
    sessionId: session.session.id,
    memberships: memberships.map(({ id, name, role }) => ({ id, name, role })),
    active: active && { id: active.id, name: active.name, role: active.role, policy: readPolicy(active.metadata) },
  };
}

export const getWorkspaceAccess = cache(async () => {
  try {
    return await readWorkspaceAccess();
  } catch {
    // Database and Better Auth errors can contain bound session query parameters.
    throw new Error("Workspace access is temporarily unavailable");
  }
});

export async function getAuthorizedWorkspace(permission: WorkspacePermission) {
  const access = await getWorkspaceAccess();
  if (!access?.active || !canAccess(access.active.role, permission, access.active.policy)) return null;
  return { user: access.user, organizationId: access.active.id, role: access.active.role, policy: access.active.policy };
}

export async function requireOrganization() {
  const access = await getAuthorizedWorkspace("workspace:view");
  if (!access) throw new Error("Organization access required");
  return access;
}
