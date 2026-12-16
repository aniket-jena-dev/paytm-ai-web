"use client";

import { useEffect, useId, useState } from "react";
import { BellIcon } from "@phosphor-icons/react/dist/ssr/Bell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { categories, type Category, type Preferences } from "./events";

const defaults: Preferences = { calls: true, campaigns: true, imports: true };
type State = "checking" | "unsupported" | "blocked" | "off" | "on" | "error";
const labels = { checking: "Checking…", unsupported: "Unavailable", blocked: "Blocked", off: "Off", on: "On", error: "Unavailable" };

async function request(organizationId: string, command: object): Promise<{ preferences?: Preferences | null; delivery?: string }> {
  const response = await fetch("/api/notifications", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ organizationId, ...command }), signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("Notifications unavailable");
  return response.json();
}

async function existingSubscription() {
  const registration = await navigator.serviceWorker.getRegistration("/");
  return registration?.pushManager.getSubscription();
}

export function NotificationSettings({ organizationId, publicKey }: { organizationId: string; publicKey?: string }) {
  const id = useId();
  const [state, setState] = useState<State>("checking");
  const [selected, setSelected] = useState(defaults);
  const [saved, setSaved] = useState(defaults);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!publicKey) return;
    let current = true;
    async function check(): Promise<State> {
      if (!window.isSecureContext || !("serviceWorker" in navigator) || !("Notification" in window) ||
          !("PushManager" in window)) return "unsupported";
      if (Notification.permission === "denied") return "blocked";
      if (Notification.permission !== "granted") return "off";
      const sub = await existingSubscription();
      if (!sub) return "off";
      const { preferences } = await request(organizationId, { action: "status", endpoint: sub.endpoint });
      if (!preferences) return "off";
      if (current) { setSelected(preferences); setSaved(preferences); }
      return "on";
    }
    check().then(value => { if (current) setState(value); }, () => { if (current) setState("error"); });
    return () => { current = false; };
  }, [organizationId, publicKey, attempt]);

  async function update(action: "save" | "test" | "disable") {
    if (busy || !publicKey) return;
    setBusy(true);
    setMessage("");
    try {
      if (action === "save") {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          if (permission === "denied") setState("blocked");
          else setMessage("Permission was dismissed. You can try again.");
          return;
        }
        await navigator.serviceWorker.register("/push-sw.js", { scope: "/" });
        const registration = await navigator.serviceWorker.ready;
        const sub = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey });
        await request(organizationId, {
          action, preferences: selected, subscription: { endpoint: sub.endpoint, keys: sub.toJSON().keys },
        });
        setSaved(selected);
        setState("on");
        setMessage("Notification settings saved.");
      } else {
        const sub = await existingSubscription();
        if (!sub) { setState("off"); setMessage("Enable notifications again on this device."); return; }
        const { delivery } = await request(organizationId, { action, endpoint: sub.endpoint });
        if (action === "disable") {
          // The browser subscription may also serve another workspace.
          setState("off");
          setMessage("Notifications are off for this workspace.");
        } else if (delivery === "expired") {
          await sub.unsubscribe();
          setState("off");
          setMessage("Subscription expired. Enable notifications again.");
        } else if (delivery === "wait") setMessage("Wait 30 seconds between tests.");
        else if (delivery === "accepted") setMessage("Test sent. Check your device notifications.");
        else setMessage("The push service could not accept the test. Try again later.");
      }
    } catch {
      setMessage("Could not complete this request. Check site permissions and try again.");
    } finally { setBusy(false); }
  }

  const on = state === "on";
  const changed = (Object.keys(categories) as Category[]).some(key => saved[key] !== selected[key]);
  return <Card id="notifications" className="scroll-mt-20">
    <CardHeader>
      <CardTitle><h2 className="flex flex-wrap items-center gap-2">
        <BellIcon aria-hidden weight="duotone" className="size-5 text-primary" />Browser notifications
        <Badge variant={on ? "secondary" : "outline"}>{publicKey ? labels[state] : "Not configured"}</Badge>
      </h2></CardTitle>
      <CardDescription>Receive alerts on this browser while signed in to this workspace. Signing out stops delivery.</CardDescription>
    </CardHeader>
    <CardContent className="grid gap-3">
      {!publicKey ? <p className="text-sm text-muted-foreground">Web Push needs to be configured on this server.</p>
        : state === "unsupported" ? <p className="text-sm">Use a supported browser on HTTPS or localhost. On iPhone, open PAI from the Home Screen.</p>
        : state === "checking" ? <Spinner aria-label="Checking notification settings" />
        : state === "blocked" || state === "error" ? <div className="flex flex-wrap items-center gap-3 text-sm">
          {state === "blocked" ? "Allow notifications in your browser’s site settings, then check again." : "Could not load notification settings."}
          <Button variant="outline" size="sm" onClick={() => { setState("checking"); setAttempt(n => n + 1); }}>Check again</Button>
        </div> : <>
          <fieldset disabled={busy} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <legend className="sr-only">Alert types</legend>
            {(Object.keys(categories) as Category[]).map(key => <Field key={key} orientation="horizontal">
              <Checkbox id={id + key} checked={selected[key]} onCheckedChange={value =>
                setSelected(prev => ({ ...prev, [key]: value === true }))} />
              <FieldLabel htmlFor={id + key} className="mobile-tap">{categories[key]}</FieldLabel>
            </Field>)}
          </fieldset>
          <div className="flex flex-wrap items-center gap-2">
            {(!on || changed) && <Button disabled={busy || !Object.values(selected).some(Boolean)} onClick={() => update("save")}>
              {on ? "Save preferences" : "Enable notifications"}</Button>}
            {on && <>
              <Button variant="outline" disabled={busy} onClick={() => update("test")}>Send test</Button>
              <Button variant="ghost" disabled={busy} onClick={() => update("disable")}>Turn off</Button>
            </>}
            {busy && <Spinner aria-label="Updating notifications" />}
          </div>
          <p role="status" className="text-sm text-muted-foreground">{message || "Alerts exclude customer details and recording links."}</p>
        </>}
    </CardContent>
  </Card>;
}
