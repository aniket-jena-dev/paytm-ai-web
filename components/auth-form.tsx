"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function AuthForm({ register = false }: { register?: boolean }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function submit(form: FormData) {
    setPending(true); setError("");
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    try {
      const result = register
        ? await authClient.signUp.email({ name: String(form.get("name")), email, password })
        : await authClient.signIn.email({ email, password });
      if (result.error) { setError(result.error.message ?? "Authentication failed."); return; }
      router.push("/overview"); router.refresh();
    } catch { setError("Unable to connect. Please try again."); }
    finally { setPending(false); }
  }
  return <form action={submit} className="auth-form">
    {register && <label>Name<input name="name" autoComplete="name" required /></label>}
    <label>Email<input name="email" type="email" autoComplete="email" required /></label>
    <label>Password<input name="password" type="password" autoComplete={register ? "new-password" : "current-password"} minLength={8} required /></label>
    {error && <p role="alert" className="auth-error">{error}</p>}
    <button disabled={pending}>{pending ? "Please wait…" : register ? "Create account" : "Sign in"}</button>
  </form>;
}
