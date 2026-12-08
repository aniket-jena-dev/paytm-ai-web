import "server-only";

import { cache } from "react";
import { asc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { member, organization } from "@/db/schema";

async function readWorkspaceAccess() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;

  const memberships = await db.select({
    id: organization.id,
    name: organization.name,
    role: member.role,
  }).from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .where(eq(member.userId, session.user.id))
    .orderBy(asc(organization.name));

  return {
    user: session.user,
    memberships,
    active: memberships.find(({ id }) => id === session.session.activeOrganizationId),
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

export async function requireOrganization() {
  const access = await getWorkspaceAccess();
  if (!access?.active) throw new Error("Organization access required");
  return { user: access.user, organizationId: access.active.id, role: access.active.role };
}
