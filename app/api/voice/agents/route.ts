import { z } from "zod";
import { agentConfig, MAX_AGENT_REQUEST_BYTES } from "@/features/voice/contract";
import { createDraft, findAgent, publishDraft, updateDraft } from "@/features/voice/agents";
import { archiveAgentPrompt } from "@/features/voice/prompt-storage";
import { problem, readJson, sameOrigin, voiceAdmin } from "@/features/voice/server";

const input = z.discriminatedUnion("operation", [
  z.strictObject({ operation: z.literal("create"), config: agentConfig }),
  z.strictObject({ operation: z.literal("save"), agentId: z.uuid(), config: agentConfig }),
  z.strictObject({ operation: z.literal("publish"), agentId: z.uuid() }),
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
    const version = await publishDraft(workspace.id, command.agentId);
    if (version === null) return problem("Agent not found.", 404);
    if (version === "invalid") return problem("Save a complete draft before publishing.", 409);
    return Response.json({ id: command.agentId, version });
  }

  if (command.operation === "save" && !await findAgent(workspace.id, command.agentId)) {
    return problem("Agent not found.", 404);
  }

  try {
    await archiveAgentPrompt(workspace.id, command.config.systemPrompt);
  } catch {
    return problem("Could not store the system prompt. Try again.", 503);
  }

  const [agent] = command.operation === "create"
    ? await createDraft(workspace.id, command.config)
    : await updateDraft(workspace.id, command.agentId, command.config);
  return agent ? Response.json(agent) : problem("Agent not found.", 404);
}
