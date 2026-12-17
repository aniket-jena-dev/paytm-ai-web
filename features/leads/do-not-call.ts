import "server-only";

import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { doNotCall, leadActivities, leads, member, organization } from "@/db/schema";
import { hasWorkspacePermission } from "@/lib/workspace-permissions";

export function canRemoveDoNotCall(role: string | undefined) {
  return role === "owner" || role === "admin";
}

export async function recordDoNotCall(organizationId: string, userId: string, leadId: string, expectedPhone: string,
  removal: { id: string; reason: string } | null) {
  return db.transaction(async (tx) => {
    // Use the same workspace lock as membership changes and campaign batch checks.
    await tx.select({ id: organization.id }).from(organization).where(eq(organization.id, organizationId)).for("update");
    const [actor] = await tx.select({ role: member.role }).from(member)
      .where(and(eq(member.organizationId, organizationId), eq(member.userId, userId)));
    if (!hasWorkspacePermission(actor?.role, "leads:opt-out") || (removal && !canRemoveDoNotCall(actor?.role))) return "forbidden";

    const [lead] = await tx.select({ phone: leads.phone }).from(leads)
      .where(and(eq(leads.organizationId, organizationId), eq(leads.id, leadId), isNull(leads.deletedAt))).for("update");
    if (!lead || lead.phone !== expectedPhone || !/^\+[1-9]\d{7,14}$/.test(expectedPhone)) return "unavailable";

    if (removal) {
      // A stale form must never clear a newer request for this number.
      const [block] = await tx.delete(doNotCall).where(and(eq(doNotCall.id, removal.id),
        eq(doNotCall.organizationId, organizationId), eq(doNotCall.phone, expectedPhone))).returning();
      if (!block) return "unavailable";
      // Preserve both events on every affected timeline. Independent opt-outs and consent records remain intact.
      await tx.execute(sql`insert into ${leadActivities} (organization_id, lead_id, actor_id, kind, detail, created_at)
        select ${leads.organizationId}, ${leads.id}, event.actor_id, 'suppressed', event.detail, event.created_at
        from ${leads} cross join (values
          (${block.recordedBy}::uuid, 'Added to the workspace Do Not Call list.', ${block.createdAt.toISOString()}::timestamptz),
          (${userId}::uuid, ${"Removed from the workspace Do Not Call list. " + removal.reason}, now())
        ) as event(actor_id, detail, created_at)
        where ${leads.organizationId} = ${organizationId} and ${leads.phone} = ${expectedPhone}`);
    } else {
      await tx.insert(doNotCall).values({ organizationId, phone: expectedPhone, recordedBy: userId })
        .onConflictDoNothing({ target: [doNotCall.organizationId, doNotCall.phone] });
    }
    return "saved";
  });
}
