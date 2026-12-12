"use client";

import { useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ChoiceSelect } from "@/components/choice-select";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { leadStages } from "./stages";
import { updateLead } from "./update";

function useLeadForm(id: string) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
  return <form onSubmit={submit} className="grid gap-3">
    <input type="hidden" name="kind" value="profile" />
    <input type="hidden" name="version" value={version} />
    <Field><FieldLabel htmlFor="stage">Stage</FieldLabel>
      {status === "opted_out" ? <><input type="hidden" name="stage" value={status} />Opted out</> :
        <ChoiceSelect id="stage" name="stage" className="w-full" defaultValue={status}
          options={stages.map(s => [s, s.charAt(0).toUpperCase() + s.slice(1).replaceAll("_", " ")])} />}
    </Field>
    <Field><FieldLabel htmlFor="substage">Substage</FieldLabel>
      <Input id="substage" name="substage" maxLength={100} defaultValue={substage ?? ""} placeholder="Add a substage" /></Field>
    <Field><FieldLabel htmlFor="owner">Lead owner</FieldLabel>
      <ChoiceSelect id="owner" name="owner" className="w-full min-w-0" defaultValue={owner}
        options={[["", "Unassigned"], ...members.map(m => [m.id, m.name])]} /></Field>
    <Field><FieldLabel htmlFor="email">Email</FieldLabel>
      <Input id="email" type="email" name="email" defaultValue={email ?? ""} maxLength={254} placeholder="Add email" /></Field>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    <Button variant="secondary" disabled={pending}>{pending ? "Saving…" : "Save changes"}</Button>
  </form>;
}

export function LeadNote({ id }: { id: string }) {
  const { pending, error, submit } = useLeadForm(id);
  return <form onSubmit={submit} className="grid gap-2 border-t pt-4">
    <input type="hidden" name="kind" value="note" />
    <FieldLabel htmlFor="note">Workspace note</FieldLabel>
    <textarea id="note" name="note" maxLength={2000} required rows={2} disabled={pending}
      className="min-w-0 rounded-lg border border-input bg-transparent p-3 text-sm focus-visible:ring-2 focus-visible:ring-ring"
      placeholder="Add context for the next follow-up…" />
    {error && <p role="alert" className="text-destructive">{error}</p>}
    <Button className="justify-self-end" disabled={pending}>{pending ? "Saving…" : "Add note"}</Button>
  </form>;
}
