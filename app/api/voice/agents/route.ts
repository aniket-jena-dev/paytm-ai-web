import { z } from "zod";
import { agentConfig, MAX_AGENT_REQUEST_BYTES } from "@/features/voice/contract";
import { findAgent, publishDraft, saveDraft } from "@/features/voice/agents";
import { archiveAgentPrompt } from "@/features/voice/prompt-storage";
import { promptVariables } from "@/features/voice/runtime";
import { problem, readJson, sameOrigin, voiceAdmin, voiceService, getVoicePresets } from "@/features/voice/server";

const input = z.discriminatedUnion("operation", [
  z.strictObject({ operation: z.literal("create"), requestId: z.uuid().toLowerCase(), config: agentConfig }),
  z.strictObject({ operation: z.literal("save"), agentId: z.uuid(), draftVersion: z.iso.datetime(), config: agentConfig }),
  z.strictObject({ operation: z.literal("publish"), agentId: z.uuid(), draftVersion: z.iso.datetime() }),
]);

export async function POST(request: Request) {
  if (!sameOrigin(request)) return problem("Invalid request origin.", 403);
  const workspace = await voiceAdmin();
  if (!workspace) return problem("Workspace owner or admin access required.", 403);
  const body = input.safeParse(await readJson(request, MAX_AGENT_REQUEST_BYTES));
  if (!body.success) {
    const issue = body.error.issues[0];
    return problem(issue.path.filter((part) => part !== "config").join(".") + ": " + issue.message, 400);
  }

  const command = body.data;
  if (command.operation === "publish") {
    const service = voiceService();
    const version = await publishDraft(workspace, command.agentId, command.draftVersion, service ? await getVoicePresets(service) : undefined);
    if (version === null) return problem("Agent not found.", 404);
    if (typeof version === "string") return problem(version, 409);
    return Response.json({ id: command.agentId, version });
  }

  if (!promptVariables(command.config.systemPrompt)) {
    return problem("Use up to 16 distinct variables with names like {{lead_name}}.", 422);
  }
  if (command.operation === "save" && !await findAgent(workspace.id, command.agentId)) {
    return problem("Agent not found.", 404);
  }

  try {
    await archiveAgentPrompt(workspace.id, command.config.systemPrompt);
  } catch {
    return problem("Could not store the system prompt. Try again.", 503);
  }

  const agent = await saveDraft(workspace, command.config, command);
  return agent ? Response.json(agent) : problem("Draft changed or unavailable. Copy your edits and reload.", 409);
}
