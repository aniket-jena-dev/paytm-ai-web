import { z } from "zod";

const preset = z.string().trim().min(1).max(100).regex(/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/);
export const MAX_SYSTEM_PROMPT_BYTES = 1024 * 1024;
// JSON can escape a single byte of prompt text as six ASCII characters.
export const MAX_AGENT_REQUEST_BYTES = MAX_SYSTEM_PROMPT_BYTES * 6 + 32 * 1024;
export const systemPrompt = z.string().trim().min(1).max(MAX_SYSTEM_PROMPT_BYTES)
  .refine((value) => new TextEncoder().encode(value).byteLength <= MAX_SYSTEM_PROMPT_BYTES,
    "The UTF-8 system prompt must be 1 MiB or smaller.")
  .refine((value) => !value.includes("\x00"), "Remove null characters from the prompt.");

export const speedRange = new Map([
  ["google", [0.25, 2]], ["cartesia", [0.6, 1.5]], ["elevenlabs", [0.7, 1.2]], ["deepgram", [0.5, 1.5]],
]);
const speech = z.strictObject({
  provider: preset, voice: preset, speed: z.number().optional(),
  stability: z.number().min(0).max(1).optional(), similarityBoost: z.number().min(0).max(1).optional(),
}).superRefine(({ provider, speed, stability, similarityBoost }, ctx) => {
  const range = speedRange.get(provider);
  if (speed !== undefined && (!range || speed < range[0] || speed > range[1] ||
    (provider === "deepgram" && !Number.isInteger(speed * 20)))) {
    ctx.addIssue({ code: "custom", path: ["speed"], message: "Unsupported speed for this voice provider." });
  }
  if (provider !== "elevenlabs" && (stability !== undefined || similarityBoost !== undefined)) {
    ctx.addIssue({ code: "custom", message: "Stability and similarity boost require ElevenLabs." });
  }
});

export const agentConfig = z.strictObject({
  name: z.string().trim().min(1).max(100),
  systemPrompt,
  firstMessage: z.string().trim().min(1).max(1000).optional(),
  language: z.string().trim().regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,2}$/),
  stt: z.strictObject({ provider: z.literal("deepgram"), model: preset }),
  llm: z.strictObject({ provider: z.literal("gemini"), model: preset }),
  tts: speech,
  idleTimeoutSeconds: z.number().int().min(5).max(600).optional(),
});
export type AgentConfig = z.infer<typeof agentConfig>;

export const voiceRehearsal = z.enum(["digital_gold", "digital_silver", "mutual_funds", "unknown", "hindi_gold"]);

export const voicePresets = z.strictObject({
  version: z.literal(1),
  languages: z.array(agentConfig.shape.language).min(1).max(20),
  stt: agentConfig.shape.stt,
  llm: agentConfig.shape.llm,
  llmModels: z.array(preset).min(1).max(20).optional(),
  tts: agentConfig.shape.tts,
  voices: z.array(z.strictObject({ id: preset, label: z.string().trim().min(1).max(100) })).max(30).optional(),
  ttsProviders: z.array(z.strictObject({
    id: preset, label: z.string().trim().min(1).max(100), defaultVoice: preset,
    voices: z.array(z.strictObject({ id: preset, label: z.string().trim().min(1).max(100) })).min(1).max(30),
  })).max(10).optional(),
  recordings: z.boolean().optional(),
  controls: z.boolean().optional(),
});
export type VoicePresets = z.infer<typeof voicePresets>;

export function incompatiblePreset(config: AgentConfig, presets: VoicePresets) {
  if (!presets.controls && (config.idleTimeoutSeconds !== undefined || config.tts.speed !== undefined ||
      config.tts.stability !== undefined || config.tts.similarityBoost !== undefined)) return "voice service with tuning controls";
  if (!presets.languages.includes(config.language)) return "language";
  if (config.stt.model !== presets.stt.model) return "speech recognition model";
  if (!(presets.llmModels ?? [presets.llm.model]).includes(config.llm.model)) return "Gemini model";
  const provider = presets.ttsProviders?.find(p => p.id === config.tts.provider);
  if (!provider && config.tts.provider !== presets.tts.provider) return "speech provider";
  const voices = provider?.voices ?? presets.voices ?? [];
  if (config.tts.voice !== (provider?.defaultVoice ?? presets.tts.voice) &&
      !voices.some(v => v.id === config.tts.voice)) return "voice";
}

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

export const callTranscript = z.array(z.strictObject({
  speaker: z.enum(["caller", "agent"]),
  text: z.string().trim().min(1).max(8000),
  interrupted: z.boolean(),
  startMs: z.number().int().min(0).max(600000).optional(),
  endMs: z.number().int().min(0).max(600000).optional(),
  partial: z.boolean().optional(),
  captured: z.boolean().optional(),
})).min(1).max(600);

const voiceEventBase = z.strictObject({
  version: z.literal(1), id: z.uuid(), callId: z.uuid(),
  occurredAt: z.iso.datetime(),
});

export const voiceEvent = z.discriminatedUnion("type", [
  voiceEventBase.extend({
    type: z.enum(["connected", "completed", "failed", "cancelled"]),
    durationSeconds: z.number().int().min(0).max(600).optional(),
    outcome: z.string().trim().max(300).optional(),
  }),
  voiceEventBase.extend({
    type: z.literal("artifacts"),
    transcript: callTranscript.optional(),
    part: z.number().int().min(0).max(63).optional(),
    parts: z.number().int().min(1).max(64).optional(),
    recordingFailed: z.literal(true).optional(),
    recordingObjectKey: z.string().max(80).optional(),
  }),
]);

export function browserRecordingKey(callId: string) {
  return `browser-tests/${callId}.wav`;
}
export const terminalStatuses = ["completed", "failed", "cancelled"] as const;
export const isTerminal = (status: string) => terminalStatuses.some((value) => value === status);
