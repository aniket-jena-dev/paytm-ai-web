"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { Disclosure } from "@/components/disclosure";
import { setDoNotCall } from "./do-not-call-action";

export function DoNotCallForm({ leadId, expectedPhone, blockId }: { leadId: string; expectedPhone: string; blockId: string | null }) {
  const [error, action, pending] = useActionState(setDoNotCall.bind(null, leadId, expectedPhone, blockId), "");

  return (
    <Disclosure label={blockId ? "Remove from Do Not Call" : "Record a Do Not Call request"} keepMounted>
      <form action={action}>
        <FieldGroup className="mt-2 gap-3">
          <p className="text-sm text-muted-foreground">{blockId
            ? "This removes the workspace block for every lead with this number. Other opt-outs still apply. This does not grant consent."
            : "This blocks the number for outbound calls across this workspace."}</p>
          {blockId && <Field>
            <FieldLabel htmlFor="dnc-reason">Reason for removal</FieldLabel>
            <Textarea id="dnc-reason" name="reason" required maxLength={300} rows={2} disabled={pending} />
          </Field>}
          <Field orientation="horizontal">
            <Checkbox id="confirm-dnc" name="confirm" value="on" required disabled={pending} />
            <FieldLabel htmlFor="confirm-dnc" className="min-h-11 cursor-pointer">{blockId
              ? "I verified the contact withdrew the request or the block was recorded in error."
              : "The contact asked to stop receiving calls."}</FieldLabel>
          </Field>
          {error && <p role="alert" className="text-destructive">{error}</p>}
          <Button type="submit" variant="outline" disabled={pending} className="h-auto min-h-10 whitespace-normal">
            {pending ? "Saving…" : blockId ? "Confirm removal" : "Add to Do Not Call"}
          </Button>
        </FieldGroup>
      </form>
    </Disclosure>
  );
}
