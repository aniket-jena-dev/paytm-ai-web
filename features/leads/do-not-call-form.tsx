"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { Disclosure } from "@/components/disclosure";
import { addToDoNotCall } from "./do-not-call-action";

export function DoNotCallForm({ leadId, expectedPhone }: { leadId: string; expectedPhone: string }) {
  const [error, action, pending] = useActionState(addToDoNotCall.bind(null, leadId, expectedPhone), "");

  return (
    <Disclosure label="Record a Do Not Call request" className="border-t pt-3" keepMounted>
      <form action={action} className="mt-3 grid gap-3">
        <p className="text-muted-foreground">This blocks the number for outbound calls across this workspace.</p>
        <Field orientation="horizontal">
          <Checkbox id="confirm-dnc" name="confirm" value="on" required disabled={pending} />
          <FieldLabel htmlFor="confirm-dnc" className="min-h-11 cursor-pointer">The contact asked to stop receiving calls.</FieldLabel>
        </Field>
        {error && <p role="alert">{error}</p>}
        <Button type="submit" variant="outline" disabled={pending} className="justify-self-start">
          {pending ? "Saving…" : "Add to Do Not Call"}
        </Button>
      </form>
    </Disclosure>
  );
}
