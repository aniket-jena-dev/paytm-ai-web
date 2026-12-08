import "server-only";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { member } from "@/db/schema";

/** Resolve the organization from the session and verify membership on every use. */
export async function requireOrganization() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || !session.session.activeOrganizationId) throw new Error("Organization access required");
  const [membership] = await db.select().from(member).where(and(
    eq(member.organizationId, session.session.activeOrganizationId),
    eq(member.userId, session.user.id),
  )).limit(1);
  if (!membership) throw new Error("Organization access required");
  return { user: session.user, organizationId: membership.organizationId, role: membership.role };
}
