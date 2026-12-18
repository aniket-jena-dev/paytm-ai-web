import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { agentConfig, incompatiblePreset, MAX_SYSTEM_PROMPT_BYTES, voicePresets } from "./contract";
import { readPromptFile } from "./prompt-file";
import { promptVariables, resolvePrompt, runtimeValues } from "./runtime";

const agent = {
  name: "Meera", language: "en-hi", stt: { provider: "deepgram" as const, model: "nova-3" },
  llm: { provider: "gemini" as const, model: "test" }, tts: { provider: "google", voice: "Kore" },
  systemPrompt: "You are {{agent_name}}. {{ lead_name }} wants {{product_interest}} on {{date}}. Use {{language}}.",
};

test("Meera's upload and new draft share a complete five-field campaign template", async () => {
  const source = await readFile("public/prompts/meera-paytm-investments.md", "utf8");
  const template = await readPromptFile(new File([source], "meera.md"));
  assert.equal(template, source.trimEnd());
  assert.doesNotMatch(template, /rehearsal|practice call|simulation|\b(?:demo|test)\b/i);
  assert.match(template, /I’m Meera, an AI assistant from PAI/);
  assert.match(template, /A question in another language is NOT a new preference/);
  assert.match(template, /senior investment advisor/);
  assert.match(template, /सीनियर एडवाइज़र/);
  assert.match(template, /SIP stands for Systematic Investment Plan/);
  assert.deepEqual(promptVariables(template), {
    automatic: ["language", "product_interest"], inputs: ["prior_enquiry", "current_offer", "handoff"],
  });
  const samples = { prior_enquiry: "Unverified", current_offer: "None", handoff: "Unavailable" };
  const prompt = resolvePrompt({ ...agent, systemPrompt: template }, "digital_silver", samples);
  assert(prompt);
  assert.match(prompt, /product_interest: Digital silver/);
  assert.doesNotMatch(prompt, /\{\{|\}\}/);
});

test("runtime fields are discovered once, filled at call time and cannot override server context", () => {
  const when = new Date("2026-05-03T21:00:00Z");
  const vars = runtimeValues.parse({ lead_name: "  Riya  " });
  assert.deepEqual(promptVariables("{{city}} and {{city}}")?.inputs, ["city"]);
  assert.equal(resolvePrompt(agent, "digital_gold", vars, when), "You are Meera. Riya wants Digital gold on 4 May 2026. Use en-hi.");
  assert.match(agent.systemPrompt, /{{agent_name}}/);
  assert.equal(resolvePrompt(agent, undefined, {}), null);
  assert.equal(resolvePrompt(agent, undefined, { ...vars, agent_name: "Someone" }), null);
  assert.equal(promptVariables("{{missing brace}"), null);
  assert.equal(promptVariables("{{constructor}}"), null);
  assert.equal(runtimeValues.safeParse({ city: "{{time}}" }).success, false);
  assert.equal(resolvePrompt({ ...agent, systemPrompt: "{{city}}".repeat(10000) }, undefined, { city: "a".repeat(120) }), null);
  assert.equal(resolvePrompt({ ...agent, systemPrompt: "x".repeat(MAX_SYSTEM_PROMPT_BYTES - 10) + "{{city}}" },
    undefined, { city: "मुंबई" }), null);
});

test("speech settings respect provider limits, including zero-valued controls and older services", () => {
  const valid = (provider: string, settings: object) => agentConfig.safeParse({
    ...agent, tts: { ...agent.tts, provider, ...settings },
  }).success;
  assert(valid("google", { speed: 1.5 }));
  assert(!valid("google", { stability: 0.5 }));
  assert(!valid("cartesia", { speed: 1.6 }));
  assert(!valid("deepgram", { speed: 0.77 }));
  assert(!valid("gemini", { speed: 1 }));
  assert(valid("elevenlabs", { speed: 1.2, stability: 0, similarityBoost: 1 }));
  assert(!valid("elevenlabs", { similarityBoost: -1 }));
  for (const idleTimeoutSeconds of [0, 4, 5.5, 601]) assert(!agentConfig.safeParse({ ...agent, idleTimeoutSeconds }).success);
  const presets = voicePresets.parse({ version: 1, languages: ["en-hi"], llm: agent.llm, stt: agent.stt, tts: agent.tts });
  assert.equal(incompatiblePreset(agent, presets), undefined);
  assert(incompatiblePreset({ ...agent, idleTimeoutSeconds: 60 }, presets));
  assert.equal(incompatiblePreset({ ...agent, idleTimeoutSeconds: 60 }, { ...presets, controls: true }), undefined);
});
