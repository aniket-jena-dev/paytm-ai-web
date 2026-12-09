"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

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

    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description: value("description") || null,
          product: filters || value("product") === "any" ? null : value("product"),
          restrictToImports: !filters && value("audience") === "imports",
          audienceFilters: filters,
          agentRevisionId,
        }),
      });
      const result = await response.json();
      if (!response.ok || typeof result?.id !== "string") {
        setError(typeof result?.error === "string" ? result.error : "Could not create the campaign. Try again.");
        setPending(false);
        return;
      }
      router.push("/campaigns/" + encodeURIComponent(result.id));
    } catch {
      setError("Could not create the campaign. Try again.");
      setPending(false);
    }
  }

  return (
    <Card className="max-w-3xl">
      <CardContent>
        <form onSubmit={createDraft}>
          <fieldset disabled={pending} className="grid gap-6">
            <FieldGroup className="gap-5">
              <Field>
                <FieldLabel htmlFor="campaign-name">Campaign name</FieldLabel>
                <Input id="campaign-name" name="name" maxLength={100} required />
              </Field>
              <Field>
                <FieldLabel htmlFor="campaign-description">Description (optional)</FieldLabel>
                <textarea id="campaign-description" name="description" maxLength={1000} rows={3}
                  className="min-w-0 rounded-lg border border-control bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30" />
              </Field>
              <Field>
                <FieldLabel htmlFor="campaign-agent">Published voice agent</FieldLabel>
                <Select name="agentRevisionId" defaultValue={agents.length === 1 ? agents[0].id : undefined}
                  required disabled={pending}>
                  <SelectTrigger id="campaign-agent" className="w-full"><SelectValue placeholder="Choose an agent revision" /></SelectTrigger>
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
                  <FieldLabel htmlFor="campaign-product">Product</FieldLabel>
                  <Select name="product" defaultValue="any" disabled={pending}>
                    <SelectTrigger id="campaign-product" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent position="popper">
                      <SelectGroup>
                        <SelectItem value="any">Any product</SelectItem>
                        {products.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel htmlFor="campaign-audience">Contact source</FieldLabel>
                  <Select name="audience" defaultValue="imports" disabled={pending}>
                    <SelectTrigger id="campaign-audience" className="w-full" aria-describedby="campaign-audience-help">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      <SelectGroup>
                        <SelectItem value="imports">Imported contacts</SelectItem>
                        <SelectItem value="all">All workspace contacts</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  <FieldDescription id="campaign-audience-help">The preview checks phone format and workspace opt-outs.</FieldDescription>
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
