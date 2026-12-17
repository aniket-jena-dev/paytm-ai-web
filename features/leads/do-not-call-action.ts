"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAuthorizedWorkspace } from "@/lib/authorization";
import { recordDoNotCall } from "./do-not-call";

export async function setDoNotCall(leadId: string, expectedPhone: string, blockId: string | null, _state: string, form: FormData) {
  if (!z.uuid().safeParse(leadId).success || !z.uuid().nullable().safeParse(blockId).success ||
    !z.string().regex(/^\+[1-9]\d{7,14}$/).safeParse(expectedPhone).success) return "Invalid lead or number.";
  if (form.get("confirm") !== "on") return "Confirm the request before saving.";
  const reason = z.string().trim().min(1).max(300).refine(text => !text.includes("\0")).safeParse(form.get("reason"));
  if (blockId && !reason.success) return "Enter a reason for removal, up to 300 characters.";
  const access = await getAuthorizedWorkspace("leads:opt-out");
  if (!access) return "You do not have permission to update Do Not Call.";
  try {
    const result = await recordDoNotCall(access.organizationId, access.user.id, leadId, expectedPhone,
      blockId && reason.success ? { id: blockId, reason: reason.data } : null);
    if (result === "forbidden") return "You do not have permission to update Do Not Call.";
    if (result !== "saved") return "This lead, number or request changed. Reload the page and try again.";
  } catch {
    return "Do Not Call could not be updated. Try again.";
  }
  revalidatePath("/leads");
  revalidatePath("/leads/[id]", "page");
  revalidatePath("/campaigns/[id]", "page");
  return "";
}
