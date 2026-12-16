"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ChoiceSelect } from "@/components/choice-select";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { leadStages } from "./stages";
import { updateLead } from "./update";

function useLeadForm(id: string) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setError("");
    start(async () => {
      try {
        const message = await updateLead(id, data);
        if (message) return setError(message);
        if (data.get("kind") === "note") form.reset();
        toast.success(data.get("kind") === "note" ? "Note added" : "Lead saved");
      } catch { setError("Unable to save changes. Try again."); }
    });
  }
  return { pending, submit, error };
}

export function LeadEditor({ id, email, version, status, substage, owner, members }: {
  id: string; email: string | null; version: string; status: string; substage: string | null;
  owner: string; members: { id: string; name: string }[];
}) {
  const { pending, error, submit } = useLeadForm(id);
  const stages = [...new Set([...leadStages, status])];
  const fields = useId();
  return <form onSubmit={submit} className="grid gap-3">
    <input type="hidden" name="kind" value="profile" />
    <input type="hidden" name="version" value={version} />
    <Field><FieldLabel htmlFor={fields + "-stage"}>Stage</FieldLabel>
      {status === "opted_out" ? <><input type="hidden" name="stage" value={status} />Opted out</> :
        <ChoiceSelect id={fields + "-stage"} name="stage" disabled={pending} className="w-full" defaultValue={status}
          options={stages.map(s => [s, s.charAt(0).toUpperCase() + s.slice(1).replaceAll("_", " ")])} />}
    </Field>
    <Field><FieldLabel htmlFor={fields + "-substage"}>Substage</FieldLabel>
      <Input id={fields + "-substage"} name="substage" readOnly={pending} maxLength={100} defaultValue={substage ?? ""} placeholder="Add a substage" /></Field>
    <Field><FieldLabel htmlFor={fields + "-owner"}>Lead owner</FieldLabel>
      <ChoiceSelect id={fields + "-owner"} name="owner" disabled={pending} className="w-full min-w-0" defaultValue={owner}
        options={[["", "Unassigned"], ...members.map(m => [m.id, m.name])]} /></Field>
    <Field><FieldLabel htmlFor={fields + "-email"}>Email</FieldLabel>
      <Input id={fields + "-email"} type="email" name="email" readOnly={pending} defaultValue={email ?? ""} maxLength={254} placeholder="Add email" /></Field>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    <Button variant="secondary" disabled={pending}>{pending ? "Saving…" : "Save changes"}</Button>
  </form>;
}

export function LeadNote({ id }: { id: string }) {
  const { pending, error, submit } = useLeadForm(id);
  const note = useId();
  return <form onSubmit={submit} className="grid gap-2 border-t pt-4">
    <input type="hidden" name="kind" value="note" />
    <FieldLabel htmlFor={note}>Workspace note</FieldLabel>
    <Textarea id={note} name="note" maxLength={2000} required rows={2} disabled={pending}
      placeholder="Add context for the next follow-up…" />
    {error && <p role="alert" className="text-destructive">{error}</p>}
    <Button className="justify-self-end" disabled={pending}>{pending ? "Saving…" : "Add note"}</Button>
  </form>;
}
