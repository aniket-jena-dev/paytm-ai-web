"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { addToDoNotCall } from "./do-not-call-action";

export function DoNotCallForm({ leadId, expectedPhone }: { leadId: string; expectedPhone: string }) {
  const [error, action, pending] = useActionState(addToDoNotCall.bind(null, leadId, expectedPhone), "");

  return (
    <details className="mt-4 border-t pt-3">
      <summary className="cursor-pointer font-medium">Record a Do Not Call request</summary>
      <form action={action} className="mt-3 grid gap-3">
        <p className="text-muted-foreground">This blocks the number for outbound calls across this workspace.</p>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="confirm" required /> The contact asked to stop receiving calls.
        </label>
        {error && <p role="alert">{error}</p>}
        <Button type="submit" variant="outline" disabled={pending} className="justify-self-start">
          {pending ? "Saving…" : "Add to Do Not Call"}
        </Button>
      </form>
    </details>
  );
}
