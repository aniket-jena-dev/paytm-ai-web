"use client";

import { useId, useState } from "react";
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { speedRange, type AgentConfig } from "./contract";

function TuningSlider({ name, label, initial, min, max, disabled, onChange }: {
  name: string; label: string; initial: number; min: number; max: number; disabled: boolean; onChange: () => void;
}) {
  const [value, setValue] = useState(initial);
  const display = name === "speed" ? value.toFixed(2) + "×" : Math.round(value * 100) + "%";
  return <Field className="gap-1">
    <div className="flex items-center justify-between gap-2">
      <span className="font-medium">{label}</span>
      <output className="tabular-nums text-muted-foreground">{display}</output>
    </div>
    <Slider name={name} aria-label={label} aria-valuetext={display} disabled={disabled}
      className="min-h-8" value={[value]} min={min} max={max} step={name === "speed" ? 0.05 : 0.01}
      onValueChange={([next]) => { setValue(next); onChange(); }} />
  </Field>;
}

export function VoiceTuning({ provider, initial, pending, onChange }: {
  provider?: string; initial?: Partial<AgentConfig>; pending: boolean; onChange: () => void;
}) {
  const id = useId();
  const range = speedRange.get(provider ?? "");
  const tts = provider === initial?.tts?.provider ? initial?.tts : undefined;
  return <FieldSet className="gap-3">
    <FieldLegend className="mb-0">Speech and timing</FieldLegend>
    <FieldGroup className="studio-fields" key={provider}>
      {range && <TuningSlider name="speed" label="Speaking speed" initial={tts?.speed ?? 1}
        min={range[0]} max={range[1]} disabled={pending} onChange={onChange} />}
      {provider === "elevenlabs" && <>
        <TuningSlider name="stability" label="Stability" initial={tts?.stability ?? 0.5}
          min={0} max={1} disabled={pending} onChange={onChange} />
        <TuningSlider name="similarityBoost" label="Similarity boost" initial={tts?.similarityBoost ?? 0.75}
          min={0} max={1} disabled={pending} onChange={onChange} />
      </>}
    </FieldGroup>
    <Field className="gap-2">
      <FieldLabel htmlFor={id}>Idle timeout (seconds)</FieldLabel>
      <Input id={id} name="idleTimeoutSeconds" type="number" min={5} max={600} step={1} required
        defaultValue={initial?.idleTimeoutSeconds ?? 300} aria-describedby={id + "-hint"} />
      <FieldDescription id={id + "-hint"}>End the call after 5–600 seconds of inactivity.</FieldDescription>
    </Field>
    {provider !== "elevenlabs" && <FieldDescription>
      {!range && "This provider sets its own speech speed. "}Stability and similarity boost require ElevenLabs.
    </FieldDescription>}
  </FieldSet>;
}
