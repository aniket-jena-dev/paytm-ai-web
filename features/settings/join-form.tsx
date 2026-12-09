"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { acceptWorkspaceInvitation } from "./actions";

export function JoinWorkspaceForm() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function accept() {
    setError("");
    startTransition(async () => {
      try {
        const result = await acceptWorkspaceInvitation(window.location.hash.slice(1));
        if (result.error) { setError(result.error); return; }
        router.replace("/settings");
        router.refresh();
      } catch {
        setError("The invitation could not be accepted. Try again.");
      }
    });
  }

  return (
    <div className="grid gap-3">
      {error && <Alert variant="destructive" role="alert"><AlertDescription>{error}</AlertDescription></Alert>}
      <Button type="button" onClick={accept} disabled={pending}>
        {pending && <Spinner data-icon="inline-start" />} Accept invitation
      </Button>
      <p className="text-sm text-muted-foreground">
        Need an account? <Link href="/register" target="_blank" className="lead-link">Register in a new tab</Link> and return here.
      </p>
      <p className="text-sm text-muted-foreground">
        Already registered? <Link href="/login" target="_blank" className="lead-link">Sign in in a new tab</Link> and return here.
      </p>
    </div>
  );
}
