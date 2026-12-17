import { z } from "zod";
import { MAX_SYSTEM_PROMPT_BYTES, systemPrompt, type AgentConfig, type voiceRehearsal } from "./contract";

const token = /\{\{\s*([a-zA-Z][a-zA-Z0-9_]{0,47})\s*\}\}/g;
const automatic = new Set(["agent_name", "date", "time", "language", "product_interest"]);
const products = { digital_gold: "Digital gold", digital_silver: "Digital silver", mutual_funds: "Mutual funds",
  hindi_gold: "Digital gold", unknown: "No recorded interest" };

export const runtimeValues = z.record(z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,47}$/),
  z.string().trim().min(1).max(120).regex(/^[^{}\p{Cc}]+$/u)).refine(values => Object.keys(values).length <= 16);

export function promptVariables(prompt: string) {
  const names = new Set<string>();
  for (const match of prompt.matchAll(token)) {
    if (match[1] === "constructor" || match[1] === "prototype") return null;
    names.add(match[1]);
    if (names.size > 16) return null;
  }
  if (prompt.replace(token, "").includes("{{")) return null;
  return { automatic: [...names].filter(name => automatic.has(name)), inputs: [...names].filter(name => !automatic.has(name)) };
}

export function resolvePrompt(config: AgentConfig, rehearsal: z.infer<typeof voiceRehearsal> | undefined,
  values: Record<string, string>, now = new Date()) {
  const keys = promptVariables(config.systemPrompt);
  if (!keys || keys.inputs.length !== Object.keys(values).length || keys.inputs.some(k => !Object.hasOwn(values, k))) return null;
  const context: Record<string, string> = {
    ...values, agent_name: config.name, language: config.language, product_interest: products[rehearsal ?? "unknown"],
    date: now.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "long" }),
    time: now.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", timeStyle: "short" }),
  };
  let length = config.systemPrompt.length;
  const rendered = config.systemPrompt.replace(token, (raw, key: string) => {
    length += context[key].length - raw.length;
    return length <= MAX_SYSTEM_PROMPT_BYTES ? context[key] : "";
  });
  if (length !== rendered.length) return null;
  const result = systemPrompt.safeParse(rendered);
  return result.success ? result.data : null;
}
