"use client";

import { Button } from "@/components/ui/button";
import { useCallback, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

const delays = [2, 3, 5, 10, 15, 25];

export function RefreshCall() {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [last, setLast] = useState("");
  const [pending, startTransition] = useTransition();
  const refresh = useCallback((manual = false) => {
    if (pending || document.hidden) return;
    setAttempt(n => manual ? 0 : n + 1);
    setLast(new Date().toLocaleTimeString());
    startTransition(() => router.refresh());
  }, [pending, router]);

  useEffect(() => {
    if (pending || attempt >= delays.length) return;
    // Resume an overdue check once. Switching tabs must never restart polling.
    function check() {
      if (document.hidden) document.addEventListener("visibilitychange", check, { once: true });
      else refresh();
    }
    const timer = window.setTimeout(check, delays[attempt] * 1000);
    return () => {
      document.removeEventListener("visibilitychange", check);
      clearTimeout(timer);
    };
  }, [refresh, attempt, pending]);

  return <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
    {pending ? "Checking call results…" : last ? "Last checked " + last : "Waiting for call results…"}
    {!pending && attempt >= delays.length && " Auto-refresh paused."}
    <Button variant="outline" size="sm" disabled={pending} onClick={() => refresh(true)}>Retry</Button>
  </div>;
}
