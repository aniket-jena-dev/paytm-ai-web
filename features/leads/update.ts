"use server";

import { and, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { leadActivities, leads, member, organization, user } from "@/db/schema";
import { getAuthorizedWorkspace } from "@/lib/authorization";
import { canAccess, readPolicy } from "@/lib/workspace-policy";
import { leadStages } from "./stages";

const text = (max: number) => z.string().trim().max(max).refine(value => !value.includes("\0"));
const change = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("note"), note: text(2000).min(1) }),
  z.object({ kind: z.literal("profile"), stage: text(120).min(1), substage: text(100), owner: z.union([z.uuid(), z.literal("")]),
    email: z.string().trim().pipe(z.union([z.email().max(254), z.literal("")])), version: z.iso.datetime() }),
]);

export async function updateLead(id: string, form: FormData) {
  const access = await getAuthorizedWorkspace("leads:edit");
  const parsed = change.safeParse(Object.fromEntries(form));
  if (!access || !z.uuid().safeParse(id).success) return "You cannot update this lead.";
  if (!parsed.success) return "Check your entry and try again.";
  const { organizationId, user: actor } = access;
  const data = parsed.data;
  try {
    const error = await db.transaction(async tx => {
      const [locked] = await tx.select({ metadata: organization.metadata }).from(organization).where(eq(organization.id, organizationId)).for("update");
      const memberIds = data.kind === "profile" && data.owner ? [actor.id, data.owner] : [actor.id];
      const members = await tx.select({ id: member.userId, role: member.role, name: user.name }).from(member)
        .innerJoin(user, eq(member.userId, user.id))
        .where(and(eq(member.organizationId, organizationId), inArray(member.userId, memberIds)));
      if (!locked || !canAccess(members.find(m => m.id === actor.id)?.role, "leads:edit", readPolicy(locked.metadata))) return "Permission denied.";
      const scope = and(eq(leads.organizationId, organizationId), eq(leads.id, id), isNull(leads.deletedAt));
      const [lead] = await tx.select({
        status: leads.status, substage: leads.substage, assignedUserId: leads.assignedUserId,
        email: leads.email, updatedAt: leads.updatedAt,
      }).from(leads).where(scope).for("update");
      if (!lead) return "Lead unavailable.";
      const rows: { kind: string; detail: string }[] = [];
      if (data.kind === "note") rows.push({ kind: "note", detail: data.note });
      else {
        if (lead.updatedAt.toISOString() !== data.version) return "This lead changed. Reload before saving.";
        const owner = members.find(m => m.id === data.owner);
        if (data.owner && !owner) return "Choose a current workspace member.";
        if (data.stage !== lead.status) {
          if (lead.status === "opted_out" || !leadStages.includes(data.stage)) return "That stage change is unavailable.";
          rows.push({ kind: "stage", detail: [lead.status, data.stage].map(s => s.replaceAll("_", " ")).join(" → ") });
        }
        if ((lead.substage ?? "") !== data.substage) rows.push({ kind: "stage", detail: "Substage · " + (data.substage || "Cleared") });
        if ((lead.assignedUserId ?? "") !== data.owner) rows.push({ kind: "owner", detail: owner?.name ?? "Unassigned" });
        const email = data.email.toLowerCase() || null;
        if (email !== lead.email) {
          if (email && (await tx.select({ id: leads.id }).from(leads).where(and(eq(leads.organizationId, organizationId),
            ne(leads.id, id), isNull(leads.deletedAt), sql`lower(btrim(${leads.email})) = ${email}`)).limit(1)).length) return "Another lead already uses this email.";
          rows.push({ kind: "contact", detail: email ? "Email updated" : "Email removed" });
        }
        if (!rows.length) return "";
        await tx.update(leads).set({ status: data.stage, substage: data.substage || null, email,
          assignedUserId: data.owner || null, updatedAt: new Date() }).where(scope);
      }
      await tx.insert(leadActivities).values(rows.map(row => ({ ...row, organizationId, leadId: id, actorId: actor.id })));
      return "";
    });
    if (error) return error;
  } catch { return "Unable to save changes. Try again."; }
  revalidatePath("/leads/" + id);
  revalidatePath("/leads");
  return "";
}
