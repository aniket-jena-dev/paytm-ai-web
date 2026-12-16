"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { previewBatchSize, type CampaignCommand } from "./contract";

type Panel = {
  id: string; version: number; status: string; startsAt: string | null; endsAt: string | null; manager: boolean;
  progress: { total: number; checked: number; eligible: number; optedOut: number; missingPhone: number; archived: number }; hasRevision: boolean;
};

// The editor uses a single explicitly labelled zone on every operator's device.
const indiaLocal = (iso: string | null) => iso ? new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 16) : "";
function instant(form: FormData, name: string) {
  const local = form.get(name);
  return local ? new Date(String(local) + "+05:30").toISOString() : null;
}
type Action = Exclude<CampaignCommand["action"], "schedule" | "simulate">;

export function RunPanel({ id, status, version, startsAt, endsAt, manager, hasRevision, progress }: Panel) {
  const router = useRouter();
  const fields = useId();
  const [sending, setSending] = useState(false);
  const [refreshing, refresh] = useTransition();
  const [error, setError] = useState("");
  const [editedWindow, setEditedWindow] = useState<string>();
  const [notice, setNotice] = useState("");
  const editable = manager && ["draft", "preview_running", "preview_paused"].includes(status);
  const windowKey = JSON.stringify([id, startsAt, endsAt]);
  const dirty = editable && editedWindow === windowKey;
  const busy = sending || refreshing;

  async function submit(command: CampaignCommand) {
    if (busy) return;
    setSending(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/campaigns", { method: "PATCH", headers: { "content-type": "application/json" },
        body: JSON.stringify(command) });
      if (!response.ok) {
        const data = await response.json();
        setError(data.error ?? "Could not update the campaign.");
      } else {
        if (command.action === "schedule") setEditedWindow(undefined);
        setNotice(command.action === "schedule" ? "Time window saved." : "Dry run updated.");
      }
      refresh(() => router.refresh());
    } catch { setError("Connection interrupted. Refresh to check the saved progress."); }
    finally { setSending(false); }
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      void submit({ action: "schedule", id, version, startsAt: instant(form, "start"), endsAt: instant(form, "end") });
    } catch {
      setError("Check the start and end dates.");
    }
  }
  function control(action: Action, label: string) {
    return <Button type="button" disabled={busy || (dirty && action !== "pause") || (action === "start" && !hasRevision)}
      variant={action === "pause" ? "outline" : "default"} onClick={() => void submit({ id, version, action })}>{label}</Button>;
  }
  return <Card><CardHeader><CardTitle><h2>Campaign dry run</h2></CardTitle>
    <CardDescription>Starting saves the audience. Each batch checks phone format and current workspace opt-outs. No calls are placed.</CardDescription></CardHeader>
    <CardContent className="grid gap-4">
      {editable && <form key={windowKey} onSubmit={save} onReset={() => { setEditedWindow(undefined); setError(""); }} onChange={event => {
        const form = new FormData(event.currentTarget);
        const changed = form.get("start") !== indiaLocal(startsAt) || form.get("end") !== indiaLocal(endsAt);
        setEditedWindow(changed ? windowKey : undefined);
      }} className="grid gap-3">
        <FieldGroup className="grid gap-3 sm:grid-cols-2">
          <Field><FieldLabel htmlFor={fields + "-start"}>Start time (IST)</FieldLabel>
            <Input id={fields + "-start"} name="start" type="datetime-local" readOnly={busy} defaultValue={indiaLocal(startsAt)} /></Field>
          <Field><FieldLabel htmlFor={fields + "-end"}>End time (IST)</FieldLabel>
            <Input id={fields + "-end"} name="end" type="datetime-local" readOnly={busy} defaultValue={indiaLocal(endsAt)} /></Field>
        </FieldGroup><Button type="submit" disabled={busy || !dirty} variant="outline" className="justify-self-start">Save time window</Button>
        {dirty && <Button type="reset" variant="ghost" disabled={busy} className="justify-self-start">Discard changes</Button>}
      </form>}
      {dirty && <p className="text-sm text-muted-foreground">Save or discard your changes before continuing. You can still pause a running dry run.</p>}
      {progress.total > 0 && <div>
        <p className="font-medium">{progress.checked} of {progress.total} checked</p>
        <Progress value={progress.checked} max={progress.total} aria-label="Dry run progress" />
        <dl className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
          {[
            ["Ready for dry run", progress.eligible], ["Do not call", progress.optedOut],
            ["Missing or invalid phone", progress.missingPhone], ["Archived", progress.archived],
            ["Other exclusions", progress.checked - progress.eligible - progress.optedOut - progress.missingPhone - progress.archived],
            ["Pending", progress.total - progress.checked],
          ].map(([label, value]) => <div key={label}>
            <dt className="text-muted-foreground">{label}</dt><dd className="font-medium tabular-nums">{value}</dd>
          </div>)}
        </dl>
      </div>}
      {editable && <div className="flex flex-wrap gap-2">
        {status === "draft" && control("start", "Start dry run")}
        {status === "draft" && !hasRevision && <p>Choose a published agent in a new draft to start a dry run.</p>}
        {status === "preview_running" && <>{control("advance", "Check next " + Math.min(previewBatchSize, progress.total - progress.checked))}{control("pause", "Pause dry run")}</>}
        {status === "preview_paused" && control("resume", "Resume dry run")}
      </div>}
      {error && <Alert variant="destructive"><AlertDescription role="alert">{error}</AlertDescription></Alert>}
      {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
    </CardContent></Card>;
}
