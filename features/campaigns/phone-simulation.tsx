"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ChoiceSelect } from "@/components/choice-select";
import { Button } from "@/components/ui/button";

export function PhoneSimulation({ id, version, contacts }: {
  id: string; version: number; contacts: [string, string][];
}) {
  const [lead, setLead] = useState("");
  const [outcome, setOutcome] = useState("answered");
  const [pending, setPending] = useState(false);
  const router = useRouter();
  const selected = contacts.some(([key]) => key === lead) ? lead : contacts[0]?.[0];
  if (!selected) return null;
  async function simulate() {
    setPending(true);
    try {
      const response = await fetch("/api/campaigns", { method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "simulate", id, version, leadId: selected, outcome }) });
      const result = await response.json();
      if (response.ok) toast.success(result.outcome + ". Saved in Calls.");
      else toast.error(result.error ?? "Simulation unavailable.");
      router.refresh();
    } catch { toast.error("Connection interrupted. Check Calls before retrying."); }
    finally { setPending(false); }
  }
  return <div className="mb-4 grid gap-2 rounded-xl border p-4">
    <h3 className="text-sm font-semibold">Phone simulation</h3>
    <p className="text-sm text-muted-foreground">Save one test outcome per checked contact. No number is dialled.</p>
    <div className="flex flex-wrap gap-2">
      <ChoiceSelect label="Checked contact" value={selected} onValueChange={setLead} options={contacts} disabled={pending}
        className="min-w-0 max-w-full flex-1 basis-40" />
      <ChoiceSelect label="Simulated outcome" value={outcome} onValueChange={setOutcome} disabled={pending}
        options={[["answered", "Answered"], ["busy", "Busy"], ["no_answer", "No answer"]]} />
      <Button type="button" variant="secondary" onClick={simulate} disabled={pending}>Simulate call</Button>
    </div>
  </div>;
}
