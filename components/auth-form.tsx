"use client";

import { useId, useLayoutEffect, useRef, useState, type ComponentProps, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightIcon } from "@phosphor-icons/react/dist/ssr/ArrowRight";
import { EnvelopeSimpleIcon } from "@phosphor-icons/react/dist/ssr/EnvelopeSimple";
import { EyeIcon } from "@phosphor-icons/react/dist/ssr/Eye";
import { EyeSlashIcon } from "@phosphor-icons/react/dist/ssr/EyeSlash";
import { LockSimpleIcon } from "@phosphor-icons/react/dist/ssr/LockSimple";
import { UserIcon } from "@phosphor-icons/react/dist/ssr/User";
import { WarningCircleIcon } from "@phosphor-icons/react/dist/ssr/WarningCircle";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth-client";

const fields = {
  name: { label: "Full name", icon: UserIcon, missing: "Enter your name." },
  email: { label: "Email address", icon: EnvelopeSimpleIcon, missing: "Enter your email address." },
  password: { label: "Password", icon: LockSimpleIcon, missing: "Enter your password." },
};

type AuthInputProps = ComponentProps<"input"> & {
  name: keyof typeof fields;
  hint?: string;
};

function AuthInput({ name, type, hint, ...props }: AuthInputProps) {
  const id = useId();
  const [message, setMessage] = useState("");
  const [revealed, setRevealed] = useState(false);
  const { label, icon: Icon, missing } = fields[name];
  const ToggleIcon = revealed ? EyeSlashIcon : EyeIcon;

  useLayoutEffect(() => () => {
    setRevealed(false);
    setMessage("");
  }, []);

  return (
    <Field data-invalid={!!message}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <InputGroup>
        <InputGroupInput
          {...props}
          id={id}
          name={name}
          type={revealed ? "text" : type}
          required
          aria-invalid={!!message}
          aria-describedby={message ? id + "-error" : hint ? id + "-hint" : undefined}
          onInvalid={event => {
            event.preventDefault();
            const input = event.currentTarget;
            if (input.validity.typeMismatch) setMessage("Enter a valid email address.");
            else if (input.validity.tooShort) setMessage("Use at least 8 characters.");
            else setMessage(missing);
            if (input.form?.querySelector("input:invalid") === input) input.focus();
          }}
          onChange={() => setMessage("")}
        />
        <InputGroupAddon aria-hidden><Icon weight="regular" /></InputGroupAddon>
        {name === "password" && (
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              size="icon-sm"
              aria-label={revealed ? "Hide password" : "Show password"}
              aria-controls={id}
              onClick={() => setRevealed(value => !value)}
            >
              <ToggleIcon aria-hidden />
            </InputGroupButton>
          </InputGroupAddon>
        )}
      </InputGroup>
      {message ? <FieldError id={id + "-error"}>{message}</FieldError> :
        hint && <FieldDescription id={id + "-hint"}>{hint}</FieldDescription>}
    </Field>
  );
}

export function AuthForm({ register = false }: { register?: boolean }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const passwordInput = useRef<HTMLInputElement>(null);

  // Next can keep a hidden route's form in the DOM during navigation.
  useLayoutEffect(() => {
    const input = passwordInput.current;
    return () => {
      if (input) input.value = "";
      setError("");
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    const email = String(form.get("email")).trim();
    const password = String(form.get("password"));
    try {
      const result = register
        ? await authClient.signUp.email({ name: String(form.get("name")).trim(), email, password })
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
    <form method="post" onSubmit={submit} onInput={() => setError("")} aria-busy={pending}>
      <FieldGroup>
        {register && (
          <AuthInput name="name" type="text" autoComplete="name" placeholder="Your full name"
            pattern=".*\S.*" readOnly={pending} />
        )}
        <AuthInput name="email" type="email" autoComplete="email" placeholder="you@company.com"
          autoCapitalize="none" spellCheck={false} readOnly={pending} />
        <AuthInput ref={passwordInput} name="password" type="password"
          placeholder={register ? "Create a password" : "Enter your password"}
          autoComplete={register ? "new-password" : "current-password"} minLength={8}
          hint={register ? "Use at least 8 characters." : undefined} readOnly={pending} />
        {error && (
          <Alert variant="destructive">
            <WarningCircleIcon weight="duotone" aria-hidden />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <Button className="pai-auth-submit" type="submit" disabled={pending}>
          {pending ? <><Spinner data-icon="inline-start" />{register ? "Creating account…" : "Signing in…"}</> :
            <>{register ? "Create account" : "Sign in"}<ArrowRightIcon data-icon="inline-end" weight="bold" aria-hidden /></>}
        </Button>
      </FieldGroup>
    </form>
  );
}
