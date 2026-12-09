import "server-only";

import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { agentRevisions, agents } from "@/db/schema";
import { agentConfig, type AgentConfig } from "./contract";

type Agent = typeof agents.$inferSelect;

export function savedConfig(agent: Agent) {
  const languages = Array.isArray(agent.supportedLanguages) ? agent.supportedLanguages : [];
  return agentConfig.safeParse({
    name: agent.name, systemPrompt: agent.systemPrompt, firstMessage: agent.firstMessage || undefined,
    language: languages[0], stt: agent.sttConfiguration, llm: agent.llmConfiguration, tts: agent.ttsConfiguration,
  });
}

function draftFields(config: AgentConfig) {
  return {
    name: config.name, systemPrompt: config.systemPrompt, firstMessage: config.firstMessage ?? null,
    supportedLanguages: [config.language], sttConfiguration: config.stt, llmConfiguration: config.llm,
    ttsConfiguration: config.tts, updatedAt: new Date(),
  };
}

export async function listAgents(organizationId: string) {
  return db.select({ id: agents.id, name: agents.name, status: agents.status, updatedAt: agents.updatedAt })
    .from(agents).where(eq(agents.organizationId, organizationId)).orderBy(desc(agents.updatedAt)).limit(100);
}

export async function findAgent(organizationId: string, id: string) {
  const [agent] = await db.select().from(agents)
    .where(and(eq(agents.id, id), eq(agents.organizationId, organizationId)));
  return agent;
}

export function createDraft(organizationId: string, config: AgentConfig) {
  return db.insert(agents).values({ ...draftFields(config), organizationId, agentType: "voice" })
    .returning({ id: agents.id });
}

export function updateDraft(organizationId: string, id: string, config: AgentConfig) {
  return db.update(agents).set({ ...draftFields(config), status: "draft" })
    .where(and(eq(agents.organizationId, organizationId), eq(agents.id, id))).returning({ id: agents.id });
}

export function publishDraft(organizationId: string, id: string) {
  return db.transaction(async (tx) => {
    const [agent] = await tx.select().from(agents)
      .where(and(eq(agents.organizationId, organizationId), eq(agents.id, id))).for("update");
    if (!agent) return null;
    const config = savedConfig(agent);
    if (!config.success) return "invalid" as const;

    const [latest] = await tx.select().from(agentRevisions).where(and(
      eq(agentRevisions.organizationId, organizationId), eq(agentRevisions.agentId, id),
    )).orderBy(desc(agentRevisions.version)).limit(1);
    const previous = latest && agentConfig.safeParse(latest.configuration);
    const same = previous?.success && JSON.stringify(previous.data) === JSON.stringify(config.data);
    const version = same && latest ? latest.version : (latest?.version ?? 0) + 1;
    if (!same) await tx.insert(agentRevisions).values({
      organizationId, agentId: id, version, configuration: config.data,
    });
    await tx.update(agents).set({ status: "published" })
      .where(and(eq(agents.organizationId, organizationId), eq(agents.id, id)));
    return version;
  });
}

export async function versionsFor(organizationId: string, id: string) {
  return db.select({ version: agentRevisions.version, createdAt: agentRevisions.createdAt }).from(agentRevisions)
    .where(and(eq(agentRevisions.organizationId, organizationId), eq(agentRevisions.agentId, id)))
    .orderBy(desc(agentRevisions.version)).limit(20);
}
