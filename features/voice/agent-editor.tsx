"use client";

import { CopyIcon as Copy } from "@phosphor-icons/react/dist/ssr/Copy";
import { useId, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { BrowserTest } from "./browser-test";
import { VoiceTuning } from "./voice-tuning";
import { promptVariables } from "./runtime";
import type { AgentConfig, VoicePresets } from "./contract";
import { paytmCampaignPrompt } from "./paytm-prompt";
import { readPromptFile } from "./prompt-file";

const presetFields = [
  ["language", "Language", 27],
  ["deepgramModel", "Speech recognition", 100],
  ["geminiModel", "Gemini model", 100],
  ["ttsProvider", "Voice provider", 100],
  ["voice", "Voice", 100],
] as const;

const presetLabels = new Map([
  ["en-hi", "Indian English and Hindi"],
  ["en-IN", "English (India)"],
  ["en-US", "English (US)"],
  ["hi-IN", "Hindi (India)"],
  ["cartesia", "Cartesia"],
  ["deepgram", "Deepgram"],
  ["default", "Default voice"],
]);

export function AgentEditor({ id, version, initial, serviceState, presets }: {
  id?: string; version?: string;
  initial?: Partial<AgentConfig>;
  serviceState: "unconfigured" | "unavailable" | "reachable";
  presets?: VoicePresets;
}) {
  const fieldId = useId();
  const visible = useRef(false);
  useLayoutEffect(() => {
    visible.current = true;
    return () => { visible.current = false; };
  }, []);
  const requestId = useRef<string | null>(null);
  const createdId = useRef<string | null>(null);
  const [draftVersion, setVersion] = useState(version);
  const router = useRouter();
  const serviceReady = serviceState === "reachable";
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [prompt, setPrompt] = useState(initial?.systemPrompt ?? (id ? "" : paytmCampaignPrompt));
  const [promptFile, setPromptFile] = useState("");
  const [promptError, setPromptError] = useState("");
  const [readingPrompt, setReadingPrompt] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");
  const variables = useMemo(() => promptVariables(prompt), [prompt]);

  const preferredVoice = !initial?.tts ? presets?.ttsProviders?.find(({ id }) => id === "deepgram") : undefined;
  const defaults = {
    language: initial?.language ?? presets?.languages[0] ?? "en-IN",
    deepgramModel: initial?.stt?.model ?? presets?.stt.model,
    geminiModel: initial?.llm?.model ?? presets?.llm.model,
    ttsProvider: initial?.tts?.provider ?? preferredVoice?.id ?? presets?.tts.provider,
    voice: initial?.tts?.voice ?? preferredVoice?.defaultVoice ?? presets?.tts.voice,
  };
  const [ttsProvider, setTtsProvider] = useState(defaults.ttsProvider);
  const [ttsVoice, setTtsVoice] = useState(defaults.voice);

  const providerOptions = presets?.ttsProviders ?? [];
  const selectedProvider = providerOptions.find((provider) => provider.id === ttsProvider);
  const voiceLabels = new Map((selectedProvider?.voices ?? presets?.voices)?.map(({ id, label }) => [id, label]));
  const options = presets && {
    language: presets.languages,
    deepgramModel: [presets.stt.model],
    geminiModel: presets.llmModels ?? [presets.llm.model],
    ttsProvider: [presets.tts.provider, ...providerOptions.map(({ id }) => id)],
    voice: [selectedProvider?.defaultVoice ?? presets.tts.voice, ...voiceLabels.keys()],
  };

  function changePreset(name: (typeof presetFields)[number][0], value: string) {
    setDirty(true);
    if (name === "ttsProvider") {
      setTtsProvider(value);
      setTtsVoice(providerOptions.find(({id}) => id === value)?.defaultVoice ?? presets?.tts.voice);
    }
    if (name === "voice") setTtsVoice(value);
  }

  async function send(command: object) {
    setPending(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/voice/agents", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(command),
        signal: AbortSignal.timeout(30_000),
      });
      const result = await response.json();
      if (!response.ok) { setError(result.error ?? "The request failed."); return null; }
      return result;
    } catch { setError("Could not save the change. Try again."); return null; }
    finally { setPending(false); }
  }

  async function importPrompt(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setReadingPrompt(true);
    setPromptError("");
    setCopyStatus("");
    try {
      setPrompt(await readPromptFile(file));
      setPromptFile(file.name);
      setDirty(true);
    } catch (failure) {
      setPromptError(file.name + " was not loaded. " + (failure instanceof Error ? failure.message : "Could not read the prompt file."));
    } finally {
      setReadingPrompt(false);
    }
  }

  function usePaytmPrompt() {
    setPrompt(paytmCampaignPrompt);
    setPromptFile("");
    setPromptError("");
    setCopyStatus("");
    setDirty(true);
  }

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopyStatus("Prompt copied.");
    } catch {
      setCopyStatus("Could not copy automatically. Select the preview text to copy it.");
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || readingPrompt || promptError) return;
    if (!prompt) {
      setPromptError("Upload a system prompt before saving.");
      return;
    }
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "");
    // An in-flight create can finish while Next has this editor hidden.
    // Further saves in this form must update the same draft.
    const target = id ?? createdId.current;
    const tuning = presets?.controls
      ? Object.fromEntries(["speed", "stability", "similarityBoost"].filter(k => form.has(k)).map(k => [k, Number(form.get(k))]))
      : initial?.tts?.provider === value("ttsProvider") ? initial.tts : {};
    const result = await send({
      ...(target ? { operation: "save", agentId: target, draftVersion }
        : { operation: "create", requestId: requestId.current ??= crypto.randomUUID() }),
      config: {
        name: value("name"), systemPrompt: prompt,
        language: value("language"), stt: { provider: "deepgram", model: value("deepgramModel") },
        llm: { provider: "gemini", model: value("geminiModel") },
        tts: { ...tuning, provider: value("ttsProvider"), voice: value("voice") },
        idleTimeoutSeconds: presets?.controls ? Number(value("idleTimeoutSeconds")) : initial?.idleTimeoutSeconds,
      },
    });
    if (!result) return;
    if (!id) createdId.current = result.id;
    setVersion(result.draftVersion);
    setDirty(false);
    setMessage("Draft saved.");
    if (!visible.current) return;
    if (!id) router.replace("/agents/" + result.id);
    else router.refresh();
  }

  async function publish() {
    const result = await send({ operation: "publish", agentId: id, draftVersion });
    if (result) {
      setMessage("Published revision " + result.version + ".");
      if (visible.current) router.refresh();
    }
  }

  return (
    <div className={id ? "agent-studio" : "agent-studio new-draft"}>
      <Card className="agent-draft min-w-0">
        <CardHeader><CardTitle><h2>Draft configuration</h2></CardTitle>
          <CardDescription>{dirty ? "Unsaved changes. Save the draft to test or publish it." : "Choose voice settings and review the prompt before saving."}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={save} onChange={(event) => {
            if (event.target.id !== fieldId + "-prompt-file") setDirty(true);
          }}>
            <fieldset disabled={pending} className="grid min-w-0 gap-5">
              <Field>
                <FieldLabel htmlFor={fieldId + "-name"}>Name</FieldLabel>
                <Input id={fieldId + "-name"} name="name" maxLength={100} defaultValue={initial?.name} required />
              </Field>
              <FieldSet className="gap-3">
                <FieldLegend className="mb-0">Language and voice</FieldLegend>
                <FieldDescription>{options
                  ? ttsProvider === "deepgram" ? "Deepgram uses separate voices for Hindi and English. The first voice in each pair speaks Hindi."
                    : "Choose a voice for the selected provider. Bilingual agents switch languages during the call."
                  : "Live presets are unavailable. Enter values supported by your voice service."}</FieldDescription>
                <FieldGroup className="studio-fields">
                  {presetFields.map(([name, label, maxLength]) => {
                    const available = options?.[name];
                    const controlled = name === "ttsProvider" ? ttsProvider : name === "voice" ? ttsVoice : undefined;
                    const saved = name === "ttsProvider" || name === "voice" ? controlled : defaults[name];
                    const choices = [...new Set([...(available ?? []), ...(saved ? [saved] : [])])];

                    return (
                      <Field key={name}>
                        <FieldLabel htmlFor={fieldId + "-" + name}>{label}</FieldLabel>
                        {available ? (
                          <Select name={name} value={controlled} defaultValue={controlled === undefined ? saved : undefined}
                            onValueChange={(value) => changePreset(name, value)}
                            required disabled={pending}>
                            <SelectTrigger id={fieldId + "-" + name} className="w-full">
                              <SelectValue placeholder="Choose a preset" />
                            </SelectTrigger>
                            <SelectContent position="popper" align="start">
                              <SelectGroup>
                                {choices.map((choice) => (
                                  <SelectItem key={choice} value={choice}>
                                    {(name === "voice" ? voiceLabels.get(choice) : name === "ttsProvider"
                                      ? providerOptions.find(({ id }) => id === choice)?.label : undefined)
                                      ?? presetLabels.get(choice) ?? choice}{!available.includes(choice) && " (saved)"}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                        ) : (
                          <Input id={fieldId + "-" + name} name={name} maxLength={maxLength} defaultValue={saved} required />
                        )}
                      </Field>
                    );
                  })}
                </FieldGroup>
              </FieldSet>
              {presets?.controls ? <VoiceTuning initial={initial} provider={ttsProvider} pending={pending}
                onChange={() => setDirty(true)} /> : <FieldDescription>
                Connect an updated voice service to adjust speech and idle timeout.
              </FieldDescription>}
              <FieldSet className="gap-3">
                <FieldLegend className="mb-0">System prompt</FieldLegend>
                {prompt !== paytmCampaignPrompt && (
                  <Button type="button" size="sm" variant="outline" className="justify-self-start"
                    onClick={usePaytmPrompt} disabled={readingPrompt}>Use Paytm Money demo prompt</Button>
                )}
                <Field data-invalid={!!promptError}>
                  <FieldLabel htmlFor={fieldId + "-prompt-file"}>Upload prompt file</FieldLabel>
                  <Input id={fieldId + "-prompt-file"} type="file" accept=".txt,.md,.markdown"
                    aria-describedby={fieldId + "-prompt-file-help"} aria-invalid={!!promptError}
                    onChange={importPrompt} disabled={readingPrompt} />
                  <FieldDescription id={fieldId + "-prompt-file-help"}>
                    Choose a UTF-8 text or Markdown file up to 1 MiB. Upload another file to replace the prompt.
                  </FieldDescription>
                  {promptError && <Alert variant="destructive" role="alert"><AlertDescription>{promptError}</AlertDescription></Alert>}
                  {promptError && prompt && <Button type="button" variant="outline" onClick={() => setPromptError("")}>Keep {promptFile || "the current prompt"}</Button>}
                  {!promptError && (readingPrompt || promptFile) && (
                    <p role="status" className="break-all text-sm text-muted-foreground">
                      {readingPrompt ? "Reading prompt file…" : `Loaded ${promptFile}. Review it before saving.`}
                    </p>
                  )}
                </Field>
                <div className="grid min-w-0 gap-1">
                  <h3 className="font-medium">Runtime variables</h3>
                  <FieldDescription>
                    Use {"{{agent_name}}"}, {"{{product_interest}}"}, {"{{language}}"}, {"{{date}}"} or {"{{time}}"} (IST).
                    Add custom fields like {"{{lead_name}}"} in your file and supply sample values in the voice test.
                  </FieldDescription>
                  {!variables && <p role="alert" className="text-destructive">Use up to 16 variable names with letters, digits or underscores. Start each name with a letter.</p>}
                  {variables && <div className="flex flex-wrap gap-1">
                    {[...variables.automatic, ...variables.inputs].map(key =>
                      <code key={key} className="rounded bg-muted px-2 py-1 text-xs [overflow-wrap:anywhere]">{key}</code>)}
                  </div>}
                </div>
                {prompt && (
                  <div className="grid gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 id={fieldId + "-prompt-preview-heading"} className="text-sm font-medium">Prompt preview</h3>
                      <Button type="button" variant="outline" size="sm" onClick={copyPrompt}>
                        <Copy weight="duotone" aria-hidden="true" data-icon="inline-start" /> Copy prompt
                      </Button>
                    </div>
                    <pre tabIndex={0} aria-labelledby={fieldId + "-prompt-preview-heading"}
                      className="max-h-72 overflow-auto whitespace-pre-wrap [overflow-wrap:anywhere] rounded-lg border bg-muted p-3 text-sm">{prompt}</pre>
                    {copyStatus && <p role="status" className="text-sm text-muted-foreground">{copyStatus}</p>}
                  </div>
                )}
              </FieldSet>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={!variables || readingPrompt || !!promptError}>{pending && <Spinner data-icon="inline-start" />} Save draft</Button>
                {id && <Button type="button" variant="outline" disabled={dirty || readingPrompt || !!promptError} onClick={publish}>Publish saved draft</Button>}
              </div>
            </fieldset>
          </form>
          {error && <Alert variant="destructive" className="mt-3"><AlertDescription>{error}</AlertDescription></Alert>}
          <p role="status" className="mt-2 text-muted-foreground">{message}</p>
        </CardContent>
      </Card>
      {id && (
        <Card id={"test-" + id} className="agent-test-panel min-w-0 scroll-mt-4">
          <CardHeader><CardTitle><h2>Browser voice test</h2></CardTitle>
            <CardDescription>{serviceState === "unconfigured" ? "Configure the voice service to enable testing." : serviceState === "unavailable"
              ? "PAI could not reach the authenticated voice service. Check that it is running and refresh." : dirty
              ? "Save your changes before testing." : "Connect your microphone to test the saved draft."}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <BrowserTest agentId={id} draftVersion={draftVersion} canRecord={presets && presets.recordings === true}
              variableNames={variables?.inputs ?? []}
              disabled={!serviceReady || !variables || pending || dirty || readingPrompt || !!promptError} />
            {serviceState === "unavailable" && <Button type="button" variant="link" className="justify-self-start px-0"
              onClick={() => router.refresh()}>Refresh voice service status</Button>}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
