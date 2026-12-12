"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { WarningCircleIcon as CircleAlert } from "@phosphor-icons/react/dist/ssr/WarningCircle";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth-client";

export function AuthForm({ register = false }: { register?: boolean }) {
  const id = useId();
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const passwordInput = useRef<HTMLInputElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    try {
      const result = register
        ? await authClient.signUp.email({ name: String(form.get("name")), email, password })
        : await authClient.signIn.email({ email, password });
      if (result.error) {
        if (!register) {
          if (passwordInput.current) passwordInput.current.value = "";
          passwordInput.current?.focus();
        }
        const invalidCredentials = result.error.code === "INVALID_EMAIL_OR_PASSWORD";
        setError(invalidCredentials ? "Invalid email or password. Try again." :
          "Could not " + (register ? "create your account" : "sign in") + ". Please try again.");
        return;
      }
      router.push("/overview");
      router.refresh();
    } catch {
      setError("Unable to connect. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} aria-busy={pending}>
      <FieldGroup className="gap-4">
        {register && (
          <Field>
            <FieldLabel htmlFor={id + "-name"}>Name</FieldLabel>
            <Input id={id + "-name"} name="name" autoComplete="name" required />
          </Field>
        )}
        <Field>
          <FieldLabel htmlFor={id + "-email"}>Email</FieldLabel>
          <Input id={id + "-email"} name="email" type="email" autoComplete="email" required />
        </Field>
        <Field>
          <FieldLabel htmlFor={id + "-password"}>Password</FieldLabel>
          <Input ref={passwordInput} id={id + "-password"} name="password" type="password"
            autoComplete={register ? "new-password" : "current-password"} minLength={8} required />
        </Field>
        {error && <Alert variant="destructive"><CircleAlert weight="duotone" aria-hidden="true" /><AlertDescription>{error}</AlertDescription></Alert>}
        <Button disabled={pending}>
          {pending && <Spinner data-icon="inline-start" />}
          {pending ? "Please wait…" : register ? "Create account" : "Sign in"}
        </Button>
      </FieldGroup>
    </form>
  );
}
