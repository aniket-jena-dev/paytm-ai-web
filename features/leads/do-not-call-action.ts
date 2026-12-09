"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAuthorizedWorkspace } from "@/lib/authorization";
import { recordDoNotCall } from "./do-not-call";

export async function addToDoNotCall(leadId: string, expectedPhone: string, _state: string, form: FormData) {
  if (!z.uuid().safeParse(leadId).success || form.get("confirm") !== "on") return "Confirm the contact’s request to stop calls.";
  const access = await getAuthorizedWorkspace("campaigns:manage");
  if (!access) return "You do not have permission to update Do Not Call.";
  try {
    const result = await recordDoNotCall(access.organizationId, access.user.id, leadId, expectedPhone);
    if (result === "forbidden") return "You do not have permission to update Do Not Call.";
    if (result !== "saved") return "This lead or phone number changed. Reload the page and try again.";
  } catch {
    return "The opt-out could not be saved. Try again.";
  }
  revalidatePath("/leads");
  revalidatePath("/leads/[id]", "page");
  revalidatePath("/campaigns/[id]", "page");
  return "";
}
