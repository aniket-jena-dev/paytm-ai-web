"use client";

import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { invitationHours, memberControls, type WorkspacePolicy } from "@/lib/workspace-policy";
import { useSettingsMutation } from "./forms";

export function WorkspaceControls({ organizationId, initial }: {
  organizationId: string; initial: WorkspacePolicy;
}) {
  const [policy, setPolicy] = useState(initial);
  const { error, pending, submit } = useSettingsMutation();
  const changed = JSON.stringify(policy) !== JSON.stringify(initial);
  const revoking = initial.recordingLinks && !policy.recordingLinks;

  return <form onSubmit={event => {
    event.preventDefault();
    if (pending || !changed) return;
    submit({ operation: "policy", organizationId, expected: initial, policy });
  }}>
    <FieldGroup className="gap-5">
      <div className="grid gap-6 md:grid-cols-2">
        <FieldSet className="gap-2">
          <FieldLegend>Member permissions</FieldLegend>
          {(Object.keys(memberControls) as (keyof typeof memberControls)[]).map(key =>
            <Field orientation="horizontal" key={key}>
              <Checkbox id={key} checked={policy.member[key]} disabled={pending}
                onCheckedChange={value => setPolicy(current => ({
                  ...current, member: { ...current.member, [key]: value === true },
                }))} />
              <FieldLabel className="mobile-tap" htmlFor={key}>{memberControls[key]}</FieldLabel>
            </Field>)}
          <FieldDescription>Members can always record a Do Not Call request.</FieldDescription>
        </FieldSet>
        <FieldSet className="gap-3">
          <FieldLegend>Invitations and sharing</FieldLegend>
          <Field>
            <FieldLabel htmlFor="invite-hours">New invitations expire after</FieldLabel>
            <Select value={String(policy.invitationHours)} disabled={pending} onValueChange={value => {
              const hours = invitationHours.find(option => String(option) === value);
              if (hours) setPolicy(current => ({ ...current, invitationHours: hours }));
            }}>
              <SelectTrigger id="invite-hours" className="mobile-tap w-full"><SelectValue /></SelectTrigger>
              <SelectContent><SelectGroup>
                {invitationHours.map(hours => <SelectItem value={String(hours)} key={hours}>{hours} hours</SelectItem>)}
              </SelectGroup></SelectContent>
            </Select>
            <FieldDescription>Pending invitations keep their original expiry.</FieldDescription>
          </Field>
          <Field orientation="horizontal">
            <Checkbox id="recording-links" checked={policy.recordingLinks} disabled={pending}
              onCheckedChange={value => setPolicy(current => ({ ...current, recordingLinks: value === true }))} />
            <FieldLabel htmlFor="recording-links" className="mobile-tap">Allow public recording links</FieldLabel>
          </Field>
          <FieldDescription>Owners and admins can share audio for one hour. Transcripts stay private.</FieldDescription>
          {revoking && <Alert role="alert"><AlertDescription>
            Saving will revoke all current public recording links in this workspace. Turning sharing back on won’t restore them.
          </AlertDescription></Alert>}
        </FieldSet>
      </div>
      {error && <Alert variant="destructive" role="alert"><AlertDescription>{error}</AlertDescription></Alert>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={!changed || pending} className="mobile-tap">
          {pending && <Spinner data-icon="inline-start" />}{revoking ? "Save and revoke links" : "Save controls"}
        </Button>
        <Button type="button" variant="outline" className="mobile-tap" disabled={!changed || pending}
          onClick={() => setPolicy(initial)}>Discard changes</Button>
      </div>
    </FieldGroup>
  </form>;
}
