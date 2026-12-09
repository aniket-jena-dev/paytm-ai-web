import { MAX_SYSTEM_PROMPT_LENGTH, systemPrompt } from "./contract";

export async function readPromptFile(file: File) {
  if (!/\.(txt|md|markdown)$/i.test(file.name)) {
    throw new Error("Choose a plain-text or Markdown file.");
  }
  if (file.size > MAX_SYSTEM_PROMPT_LENGTH * 4 + 3) {
    throw new Error("This file is too large for a system prompt.");
  }

  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    throw new Error("Could not read this file as UTF-8 text.");
  }
  if (!text.trim()) throw new Error("The prompt file is empty.");
  if (text.trim().length > MAX_SYSTEM_PROMPT_LENGTH) {
    throw new Error("The prompt must be 12,000 characters or fewer.");
  }

  const parsed = systemPrompt.safeParse(text);
  if (!parsed.success) throw new Error("The prompt contains invalid text.");
  return parsed.data;
}
