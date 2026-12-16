import { z } from "zod";
import { notifyWorkspace } from "@/features/notifications/server";
import { getAuthorizedWorkspace } from "@/lib/authorization";
import { readBody, sameOrigin } from "@/features/voice/server";
import { ImportError, importOptions, MAX_FILE_BYTES } from "@/features/contact-import/contract";
import { parseContactFile } from "@/features/contact-import/parse";
import {
  confirmContactImport, createContactPreview, StaleImportError, verifyPreview,
} from "@/features/contact-import/server";

function reply(data: object, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

const sheetNumber = z.coerce.number().int().min(1).max(20);

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({ error: "Open PAI at its configured address." }, 403);
  const workspace = await getAuthorizedWorkspace("contacts:import");
  if (!workspace) return reply({ error: "Contact import is unavailable to your workspace role." }, 403);

  const contentType = request.headers.get("content-type");
  if (!contentType?.startsWith("multipart/form-data;")) return reply({ error: "Choose a contact file." }, 400);

  try {
    const bytes = await readBody(request, MAX_FILE_BYTES + 16_384);
    if (!bytes) return reply({ error: "The upload exceeds 2 MB." }, 413);
    const form = await new Response(Uint8Array.from(bytes), { headers: { "content-type": contentType } }).formData()
      .catch(() => null);
    const file = form?.get("file");
    if (!form || !(file instanceof File)) return reply({ error: "Choose a contact file." }, 400);

    const action = form.get("action");
    if (action === "inspect") {
      const sheet = sheetNumber.safeParse(form.get("sheet") ?? 1);
      if (!sheet.success) return reply({ error: "Choose a valid sheet." }, 422);
      const result = await parseContactFile(file, sheet.data, true);
      return reply({ sheets: result.sheets, headers: result.headers, rowCount: result.rows.length });
    }
    if (action === "preview") {
      let input: unknown;
      try { input = JSON.parse(String(form.get("options"))); }
      catch { return reply({ error: "Check the sheet and column mapping." }, 422); }
      const options = importOptions.safeParse(input);
      if (!options.success) return reply({ error: options.error.issues[0].message }, 422);
      return reply(await createContactPreview(workspace, await parseContactFile(file, options.data.sheet), options.data));
    }
    if (action === "confirm") {
      const token = form.get("token");
      if (typeof token !== "string") return reply({ error: "Review the file before importing." }, 422);
      const preview = verifyPreview(token, workspace);
      const selected = await parseContactFile(file, preview.options.sheet);
      const { receipt, created } = await confirmContactImport(workspace, selected, preview);
      if (created) notifyWorkspace(workspace.organizationId, { category: "imports", id: receipt.batchId });
      return reply(receipt);
    }
    return reply({ error: "Choose a valid import step." }, 400);
  } catch (error) {
    if (error instanceof ImportError) return reply({ error: error.message }, 422);
    if (error instanceof StaleImportError) return reply({ error: error.message }, 409);
    return reply({ error: "Contact import is temporarily unavailable. Try again." }, 503);
  }
}
