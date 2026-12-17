import "server-only";

import { isDeepStrictEqual } from "node:util";
import { and, desc, eq, sql } from "drizzle-orm";
import { pageSize } from "@/lib/directory";
import { db } from "@/db";
import { agentRevisions, agents, member } from "@/db/schema";
import { creationId } from "@/lib/creation-id";
import { promptVariables } from "./runtime";
import { agentConfig, incompatiblePreset, type VoicePresets, type AgentConfig } from "./contract";

type Agent = typeof agents.$inferSelect;

export function savedConfig(agent: Agent) {
  const languages = Array.isArray(agent.supportedLanguages) ? agent.supportedLanguages : [];
  return agentConfig.safeParse({
    name: agent.name, systemPrompt: agent.systemPrompt,
    ...(agent.idleTimeoutSeconds !== null ? { idleTimeoutSeconds: agent.idleTimeoutSeconds } : {}),
    ...(agent.firstMessage ? { firstMessage: agent.firstMessage } : {}),
    language: languages[0], stt: agent.sttConfiguration, llm: agent.llmConfiguration, tts: agent.ttsConfiguration,
  });
}

function draftFields(config: AgentConfig) {
  return {
    name: config.name, systemPrompt: config.systemPrompt, firstMessage: config.firstMessage ?? null,
    idleTimeoutSeconds: config.idleTimeoutSeconds ?? null,
    supportedLanguages: [config.language], sttConfiguration: config.stt, llmConfiguration: config.llm,
    ttsConfiguration: config.tts, updatedAt: new Date(),
  };
}

export async function listAgents(organizationId: string, q: string, status: string, page: number) {
  const provider = sql<string | null>`${agents.ttsConfiguration}->>'provider'`;
  const model = sql<string | null>`${agents.llmConfiguration}->>'model'`;
  return db.select({
    id: agents.id, name: agents.name, status: agents.status, updatedAt: agents.updatedAt,
    language: sql<string | null>`${agents.supportedLanguages}->>0`, provider, model,
    revision: sql<number | null>`(select max(${agentRevisions.version}) from ${agentRevisions}
      where ${agentRevisions.organizationId} = ${organizationId} and ${agentRevisions.agentId} = ${agents.id})`,
  }).from(agents).where(and(eq(agents.organizationId, organizationId),
    status ? eq(agents.status, status) : undefined,
    q ? sql`strpos(lower(concat_ws(' ', ${agents.name}, ${provider}, ${model})), lower(${q})) > 0` : undefined,
  )).orderBy(desc(agents.updatedAt), desc(agents.id)).limit(pageSize + 1).offset((page - 1) * pageSize);
}

export async function findAgent(organizationId: string, id: string) {
  const [agent] = await db.select().from(agents)
    .where(and(eq(agents.id, id), eq(agents.organizationId, organizationId)));
  return agent;
}

type Admin = { id: string; userId: string };
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function stillAdmin(tx: Transaction, admin: Admin) {
  const [actor] = await tx.select({ role: member.role }).from(member)
    .where(and(eq(member.organizationId, admin.id), eq(member.userId, admin.userId))).for("share");
  return actor?.role === "owner" || actor?.role === "admin";
}

export function saveDraft(admin: Admin, config: AgentConfig, command:
  { operation: "save"; agentId: string; draftVersion: string } | { operation: "create"; requestId: string }) {
  return db.transaction(async tx => {
    if (!await stillAdmin(tx, admin)) return null;
    const organizationId = admin.id;
    const id = command.operation === "create" ? creationId(organizationId, admin.userId, command.requestId) : command.agentId;
    const where = and(eq(agents.id, id), eq(agents.organizationId, organizationId));
    const fields = { id: agents.id, draftVersion: agents.updatedAt };
    if (command.operation === "create") {
      const [created] = await tx.insert(agents).values({ ...draftFields(config), id, organizationId, agentType: "voice" })
        .onConflictDoNothing().returning(fields);
      if (created) return created;
      // A retry is safe only while the saved draft still matches this request.
      const [existing] = await tx.select().from(agents).where(where).for("share");
      if (!existing) return null;
      const saved = savedConfig(existing);
      if (!saved.success || !isDeepStrictEqual(saved.data, config)) return null;
      return { id: existing.id, draftVersion: existing.updatedAt };
    }
    const [agent] = await tx.select(fields).from(agents).where(where).for("update");
    if (!agent || agent.draftVersion.toISOString() !== command.draftVersion) return null;
    const updatedAt = new Date(Math.max(Date.now(), agent.draftVersion.getTime() + 1));
    const [saved] = await tx.update(agents).set({ ...draftFields(config), updatedAt, status: "draft" })
      .where(where).returning(fields);
    return saved;
  });
}

export function publishDraft(admin: Admin, id: string, draftVersion: string, presets?: VoicePresets) {
  const organizationId = admin.id;
  return db.transaction(async (tx) => {
    if (!await stillAdmin(tx, admin)) return null;
    const [agent] = await tx.select().from(agents)
      .where(and(eq(agents.organizationId, organizationId), eq(agents.id, id))).for("update");
    if (!agent) return null;
    if (agent.updatedAt.toISOString() !== draftVersion) return "Draft changed. Reload before publishing.";
    const config = savedConfig(agent);
    if (!config.success) return "Save a complete draft before publishing.";
    if (!promptVariables(config.data.systemPrompt)) return "Check the runtime variables in the saved prompt.";
    if (!presets) return "Voice presets unavailable. Your draft is safe. Retry publishing later.";
    const invalid = incompatiblePreset(config.data, presets);
    if (invalid) return "Choose an available " + invalid + " and save the draft before publishing.";

    const [latest] = await tx.select().from(agentRevisions).where(and(
      eq(agentRevisions.organizationId, organizationId), eq(agentRevisions.agentId, id),
    )).orderBy(desc(agentRevisions.version)).limit(1);
    const previous = latest && agentConfig.safeParse(latest.configuration);
    const same = previous?.success && isDeepStrictEqual(previous.data, config.data);
    const version = same && latest ? latest.version : (latest?.version ?? 0) + 1;
    if (!same) await tx.insert(agentRevisions).values({
      organizationId, agentId: id, version, configuration: config.data,
    });
    if (agent.status !== "published") {
      await tx.update(agents).set({ status: "published" })
        .where(and(eq(agents.organizationId, organizationId), eq(agents.id, id)));
    }
    return version;
  });
}

export async function versionsFor(organizationId: string, id: string) {
  return db.select({ version: agentRevisions.version, createdAt: agentRevisions.createdAt }).from(agentRevisions)
    .where(and(eq(agentRevisions.organizationId, organizationId), eq(agentRevisions.agentId, id)))
    .orderBy(desc(agentRevisions.version)).limit(20);
}
