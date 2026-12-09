"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { BrowserTest } from "./browser-test";
import type { AgentConfig, VoicePresets } from "./contract";

const controls = [
  ["name", "Name", 100], ["firstMessage", "First message", 1000], ["language", "Language code", 27],
  ["deepgramModel", "Deepgram model", 100], ["geminiModel", "Gemini model", 100],
  ["ttsProvider", "TTS provider", 100], ["voice", "TTS voice", 100],
] as const;

export function AgentEditor({ id, initial, serviceReady, presets }: {
  id?: string;
  initial?: Partial<AgentConfig>;
  serviceReady: boolean;
  presets?: VoicePresets;
}) {
  const router = useRouter();
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const defaults = {
    name: initial?.name, firstMessage: initial?.firstMessage, language: initial?.language ?? presets?.languages[0] ?? "en-IN",
    deepgramModel: initial?.stt?.model ?? presets?.stt.model,
    geminiModel: initial?.llm?.model ?? presets?.llm.model,
    ttsProvider: initial?.tts?.provider ?? presets?.tts.provider,
    voice: initial?.tts?.voice ?? presets?.tts.voice,
  };

  const suggestions: Partial<Record<(typeof controls)[number][0], string[]>> = presets && {
    language: presets.languages,
    deepgramModel: [presets.stt.model],
    geminiModel: [presets.llm.model],
    ttsProvider: [presets.tts.provider],
    voice: [presets.tts.voice],
  } || {};

  async function send(command: object) {
    setPending(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/voice/agents", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(command),
      });
      const result = await response.json();
      if (!response.ok) { setError(result.error ?? "The request failed."); return null; }
      return result;
    } catch { setError("Could not save the change. Try again."); return null; }
    finally { setPending(false); }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "");
    const result = await send({
      operation: id ? "save" : "create", ...(id && { agentId: id }),
      config: {
        name: value("name"), systemPrompt: value("systemPrompt"), firstMessage: value("firstMessage"),
        language: value("language"), stt: { provider: "deepgram", model: value("deepgramModel") },
        llm: { provider: "gemini", model: value("geminiModel") },
        tts: { provider: value("ttsProvider"), voice: value("voice") },
      },
    });
    if (!result) return;
    setDirty(false);
    setMessage("Draft saved.");
    if (!id) router.replace("/agents/" + result.id);
    router.refresh();
  }

  async function publish() {
    const result = await send({ operation: "publish", agentId: id });
    if (result) { setMessage("Published revision " + result.version + "."); router.refresh(); }
  }

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader><CardTitle><h2>Draft configuration</h2></CardTitle>
          <CardDescription>{presets ? "Choose a preset from your voice service. The default voice uses the service’s configured Cartesia voice." : "Use model and voice presets supported by your voice service."}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={save} onChange={() => setDirty(true)}>
            <fieldset disabled={pending} className="grid gap-4">
              <FieldGroup className="grid gap-4 sm:grid-cols-2">
                {controls.map(([name, label, maxLength]) => (
                  <Field key={name}>
                    <FieldLabel htmlFor={name}>{label}</FieldLabel>
                    <Input id={name} name={name} maxLength={maxLength} defaultValue={defaults[name]}
                      list={suggestions[name] ? `voice-preset-${name}` : undefined} required />
                    {suggestions[name] && (
                      <datalist id={`voice-preset-${name}`}>
                        {suggestions[name].map((preset) => <option key={preset} value={preset} />)}
                      </datalist>
                    )}
                  </Field>
                ))}
              </FieldGroup>
              <Field>
                <FieldLabel htmlFor="systemPrompt">System prompt</FieldLabel>
                <textarea id="systemPrompt" name="systemPrompt" rows={7} maxLength={12000}
                  className="rounded-lg border border-control bg-card p-3 text-sm" defaultValue={initial?.systemPrompt} required />
              </Field>
              <div className="flex flex-wrap gap-2">
                <Button type="submit">{pending && <Spinner data-icon="inline-start" />} Save draft</Button>
                {id && <Button type="button" variant="outline" disabled={dirty} onClick={publish}>Publish saved draft</Button>}
              </div>
            </fieldset>
          </form>
          {error && <Alert variant="destructive" className="mt-3"><AlertDescription>{error}</AlertDescription></Alert>}
          <p role="status" className="mt-2 text-muted-foreground">{message}</p>
        </CardContent>
      </Card>
      {id && (
        <Card>
          <CardHeader><CardTitle><h2>Browser voice test</h2></CardTitle>
            <CardDescription>{!serviceReady ? "Configure the voice service to enable testing." : dirty
              ? "Save your changes before testing." : "Test the saved draft using your microphone."}</CardDescription>
          </CardHeader>
          <CardContent><BrowserTest agentId={id} disabled={!serviceReady || pending || dirty} /></CardContent>
        </Card>
      )}
    </div>
  );
}
