"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useLayoutEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { products } from "@/features/campaigns/labels";

import type { AudienceFilters } from "@/features/leads/filters";
import { describeAudience } from "./labels";

type PublishedAgent = { id: string; name: string; version: number };

export function CampaignForm({ agents, filters }: { agents: PublishedAgent[]; filters?: AudienceFilters }) {
  const request = useRef<{ body: string; id: string; controller: AbortController } | null>(null);
  const router = useRouter();
  const fields = useId();
  const [sending, setSending] = useState(false);
  const [navigating, navigate] = useTransition();
  const pending = sending || navigating;
  const [error, setError] = useState("");

  // Next may hide the form while keeping the draft alive for browser Back.
  useLayoutEffect(() => () => {
    request.current?.controller.abort();
    setSending(false);
  }, []);

  async function createDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "").trim();
    const name = value("name");
    const agentRevisionId = value("agentRevisionId");
    if (!name || !agentRevisionId) {
      setError("Enter a campaign name and choose a published voice agent.");
      return;
    }

    const draft = {
      name,
      description: value("description") || null,
      product: filters || value("product") === "any" ? null : value("product"),
      restrictToImports: !filters && value("audience") === "imports",
      audienceFilters: filters,
      agentRevisionId,
    };
    const body = JSON.stringify(draft);
    const id = request.current?.body === body ? request.current.id : crypto.randomUUID();
    const controller = new AbortController();
    request.current = { body, id, controller };
    setSending(true);
    setError("");
    try {
      const response = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...draft, requestId: id }),
        signal: controller.signal,
      });
      const result = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok || typeof result?.id !== "string") {
        setError(typeof result?.error === "string" ? result.error : "Could not create the campaign. Try again.");
        return;
      }
      navigate(() => router.push("/campaigns/" + encodeURIComponent(result.id)));
    } catch {
      if (!controller.signal.aborted) setError("Could not create the campaign. Try again.");
    } finally {
      if (!controller.signal.aborted) setSending(false);
    }
  }

  return (
    <Card className="max-w-3xl">
      <CardContent>
        <form onSubmit={createDraft}>
          <fieldset disabled={pending} className="grid gap-6">
            <FieldGroup className="gap-5">
              <Field>
                <FieldLabel htmlFor={fields + "-name"}>Campaign name</FieldLabel>
                <Input id={fields + "-name"} name="name" maxLength={100} required />
              </Field>
              <Field>
                <FieldLabel htmlFor={fields + "-description"}>Description (optional)</FieldLabel>
                <Textarea id={fields + "-description"} name="description" maxLength={1000} rows={3} />
              </Field>
              <Field>
                <FieldLabel htmlFor={fields + "-agent"}>Published voice agent</FieldLabel>
                <Select name="agentRevisionId" defaultValue={agents.length === 1 ? agents[0].id : undefined}
                  required disabled={pending}>
                  <SelectTrigger id={fields + "-agent"} className="w-full"><SelectValue placeholder="Choose an agent revision" /></SelectTrigger>
                  <SelectContent position="popper">
                    <SelectGroup>
                      {agents.map((agent) => (
                        <SelectItem key={agent.id} value={agent.id}>{agent.name} · Revision {agent.version}</SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
              {filters ? <Alert><AlertDescription>Audience from Leads · {describeAudience(filters)}</AlertDescription></Alert> : <FieldGroup className="grid gap-5 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor={fields + "-product"}>Product</FieldLabel>
                  <Select name="product" defaultValue="any" disabled={pending}>
                    <SelectTrigger id={fields + "-product"} className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent position="popper">
                      <SelectGroup>
                        <SelectItem value="any">Any product</SelectItem>
                        {products.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel htmlFor={fields + "-audience"}>Contact source</FieldLabel>
                  <Select name="audience" defaultValue="imports" disabled={pending}>
                    <SelectTrigger id={fields + "-audience"} className="w-full" aria-describedby={fields + "-audience-help"}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      <SelectGroup>
                        <SelectItem value="imports">Imported contacts</SelectItem>
                        <SelectItem value="all">All workspace contacts</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  <FieldDescription id={fields + "-audience-help"}>The preview checks phone format and workspace opt-outs.</FieldDescription>
                </Field>
              </FieldGroup>}
            </FieldGroup>
            {error && <Alert variant="destructive" role="alert"><AlertDescription>{error}</AlertDescription></Alert>}
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" className="mobile-tap">
                {pending && <Spinner data-icon="inline-start" />}
                {pending ? "Creating draft…" : "Create draft"}
              </Button>
              {!pending && <Button asChild variant="outline" className="mobile-tap"><Link href="/campaigns">Cancel</Link></Button>}
            </div>
          </fieldset>
        </form>
      </CardContent>
    </Card>
  );
}
