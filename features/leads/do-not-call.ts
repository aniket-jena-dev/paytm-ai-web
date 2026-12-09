import "server-only";

import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { doNotCall, leads, member, organization } from "@/db/schema";
import { hasWorkspacePermission } from "@/lib/workspace-permissions";

export async function recordDoNotCall(organizationId: string, userId: string, leadId: string, expectedPhone: string) {
  return db.transaction(async (tx) => {
    // Use the same workspace lock as membership changes and campaign batch checks.
    await tx.select({ id: organization.id }).from(organization).where(eq(organization.id, organizationId)).for("update");
    const [actor] = await tx.select({ role: member.role }).from(member)
      .where(and(eq(member.organizationId, organizationId), eq(member.userId, userId)));
    if (!hasWorkspacePermission(actor?.role, "campaigns:manage")) return "forbidden";

    const [lead] = await tx.select({ phone: leads.phone }).from(leads)
      .where(and(eq(leads.organizationId, organizationId), eq(leads.id, leadId), isNull(leads.deletedAt))).for("update");
    if (!lead || lead.phone !== expectedPhone || !/^\+[1-9]\d{7,14}$/.test(expectedPhone)) return "unavailable";

    await tx.insert(doNotCall).values({ organizationId, phone: expectedPhone, recordedBy: userId })
      .onConflictDoNothing({ target: [doNotCall.organizationId, doNotCall.phone] });
    return "saved";
  });
}
