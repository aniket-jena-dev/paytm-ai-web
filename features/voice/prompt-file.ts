import { MAX_SYSTEM_PROMPT_BYTES, systemPrompt } from "./contract";

export async function readPromptFile(file: File) {
  if (!/\.(txt|md|markdown)$/i.test(file.name)) {
    throw new Error("Choose a plain-text or Markdown file.");
  }
  if (file.size > MAX_SYSTEM_PROMPT_BYTES + 3) {
    throw new Error("Choose a prompt file no larger than 1 MiB.");
  }

  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    throw new Error("Could not read this file as UTF-8 text.");
  }
  if (!text.trim()) throw new Error("The prompt file is empty.");

  const parsed = systemPrompt.safeParse(text);
  if (!parsed.success) throw new Error(parsed.error.issues[0].message);
  return parsed.data;
}
