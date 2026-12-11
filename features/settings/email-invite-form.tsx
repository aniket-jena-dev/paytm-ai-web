"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";

export function EmailInviteForm() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [requiresPassword, setRequiresPassword] = useState(false);

  async function redeem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const name = fields.get("name");
    const token = window.location.hash.slice(1);
    if (!token) {
      setError("Open the original link from your invitation email.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/workspace-invites/redeem", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, token, password: fields.get("password") ?? undefined }),
      });
      if (response.ok) {
        window.location.replace("/overview");
        return;
      }
      const result = await response.json();
      if (result.requiresPassword === true) setRequiresPassword(true);
      else setError(result.error ?? "The invitation could not be accepted.");
    } catch {
      setError("The invitation could not be accepted. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={redeem}>
      <FieldGroup className="gap-4">
        <Field>
          <FieldLabel htmlFor="invitee-name">Full name</FieldLabel>
          <Input id="invitee-name" name="name" autoComplete="name" minLength={2} maxLength={80} required disabled={pending} />
          <FieldDescription>Used when creating a profile for your invited email address.</FieldDescription>
        </Field>
        {requiresPassword && <Field>
          <FieldLabel htmlFor="invitee-password">Create a password</FieldLabel>
          <Input id="invitee-password" name="password" type="password" autoComplete="new-password"
            minLength={8} maxLength={128} required disabled={pending} autoFocus />
          <FieldDescription>Use at least eight characters. You can use this password to sign in later.</FieldDescription>
        </Field>}
        {error && <Alert variant="destructive" role="alert"><AlertDescription>{error}</AlertDescription></Alert>}
        <Button disabled={pending}>{pending && <Spinner data-icon="inline-start" />} Accept invitation</Button>
        <Link href="/login" className="lead-link text-sm" target="_blank" rel="noopener noreferrer">Sign in with a password</Link>
      </FieldGroup>
    </form>
  );
}
