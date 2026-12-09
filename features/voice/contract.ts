import { z } from "zod";

const preset = z.string().trim().min(1).max(100).regex(/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/);
export const MAX_SYSTEM_PROMPT_LENGTH = 12_000;
export const systemPrompt = z.string().trim().min(1).max(MAX_SYSTEM_PROMPT_LENGTH)
  .refine((value) => !value.includes("\x00"), "Remove null characters from the prompt.");

export const agentConfig = z.strictObject({
  name: z.string().trim().min(1).max(100),
  systemPrompt,
  firstMessage: z.string().trim().min(1).max(1000),
  language: z.string().trim().regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,2}$/),
  stt: z.strictObject({ provider: z.literal("deepgram"), model: preset }),
  llm: z.strictObject({ provider: z.literal("gemini"), model: preset }),
  tts: z.strictObject({ provider: preset, voice: preset }),
});
export type AgentConfig = z.infer<typeof agentConfig>;

export const voicePresets = z.strictObject({
  version: z.literal(1),
  languages: z.array(agentConfig.shape.language).min(1).max(20),
  stt: agentConfig.shape.stt,
  llm: agentConfig.shape.llm,
  tts: agentConfig.shape.tts,
});
export type VoicePresets = z.infer<typeof voicePresets>;

export const voiceConnection = z.strictObject({
  version: z.literal(1),
  token: z.string().min(16).max(4096),
  expiresAt: z.iso.datetime(),
  offerUrl: z.url(),
  iceServers: z.array(z.strictObject({
    urls: z.union([z.string(), z.array(z.string()).min(1).max(8)]),
    username: z.string().max(256).optional(),
    credential: z.string().max(2048).optional(),
  })).max(8).optional(),
});

export const voiceEvent = z.strictObject({
  version: z.literal(1), id: z.uuid(), callId: z.uuid(),
  type: z.enum(["connected", "completed", "failed", "cancelled"]),
  occurredAt: z.iso.datetime(),
  durationSeconds: z.number().int().min(0).max(600).optional(),
  outcome: z.string().trim().max(300).optional(),
});

export const terminalStatuses = ["completed", "failed", "cancelled"] as const;
export const isTerminal = (status: string) => terminalStatuses.some((value) => value === status);
