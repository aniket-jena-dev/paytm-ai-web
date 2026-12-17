import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeftIcon as ArrowLeft } from "@phosphor-icons/react/dist/ssr/ArrowLeft";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getAuthorizedWorkspace } from "@/lib/authorization";
import { DoNotCallForm } from "@/features/leads/do-not-call-form";
import { canRemoveDoNotCall } from "@/features/leads/do-not-call";
import { getLead } from "@/features/leads/data";
import { leadLabel, LeadStage } from "@/features/leads/lead-table";
import { voiceLabels } from "@/features/leads/filters";
import { z } from "zod";
import Loading from "../../loading";

import { canAccess } from "@/lib/workspace-policy";
import { workspaceTime } from "@/lib/directory";
import { leadHistory, workspaceOwners } from "@/features/leads/activity";
import { Timeline } from "@/features/leads/timeline";
import { LeadEditor } from "@/features/leads/lead-editor";

import { listQuery, type DirectoryProps } from "@/lib/directory";

type Props = DirectoryProps & { params: Promise<{ id: string }> };

async function LeadDetails({ params, searchParams }: Props) {
  const { id } = await params;
  const [lead, access, query] = await Promise.all([getLead(id), getAuthorizedWorkspace("workspace:view"), searchParams]);
  if (!lead || !access) notFound();
  const activity = typeof query.activity === "string" ? query.activity : "all";
  const page = Math.min(10000, Math.max(1, Math.trunc(Number(query.history) || 1)));
  const back = listQuery("leads", query);
  const operator = canAccess(access.role, "leads:edit", access.policy);
  const manageDnc = canAccess(access.role, "leads:opt-out", access.policy);
  const artifacts = canAccess(access.role, "calls:artifacts", access.policy);
  const [members, history] = await Promise.all([
    workspaceOwners(access.organizationId, operator ? undefined : lead.assignedUserId),
    leadHistory(access.organizationId, lead, artifacts, activity, page),
  ]);
  const owner = members.find(m => m.id === lead.assignedUserId);
  const name = [lead.firstName, lead.lastName].filter(Boolean).join(" ");
  const received = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(lead.createdAt);
  const metadata = z.object({
    customFields: z.record(z.string(), z.string()).optional().catch(undefined),
    contactImport: z.object({ filename: z.string(), sheet: z.string(), row: z.number() }).optional().catch(undefined),
  }).safeParse(lead.metadata).data;
  const fields = [
    ["Lead score", lead.score?.toString() ?? "Unscored"],
    ["Product interest", leadLabel(lead.product)], ["Acquisition source", leadLabel(lead.source)],
    ["Received", received],
    ["Preferred language", lead.preferredLanguage ?? "—"],
    ...(!operator ? [["Owner", owner?.name ?? "Unassigned"], ["Substage", lead.substage ?? "—"], ["Email", lead.email ?? "—"]] : []),
  ];

  return (
    <>

        <Button asChild variant="outline" size="sm" className="mb-3">
          <Link href={"/leads" + back + "#lead-" + id}><ArrowLeft weight="bold" aria-hidden="true" data-icon="inline-start" /> Back to leads</Link>
        </Button>
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(17rem,30%)_minmax(0,1fr)]">
      <aside className="grid min-w-0 gap-4">
      <Card size="sm">
        <CardHeader><CardTitle><h2>Lead information</h2></CardTitle></CardHeader>
        <CardContent className="grid min-w-0 gap-4">
        <header className="grid gap-1 [overflow-wrap:anywhere]">
        <h1 className="text-xl font-semibold tracking-tight" tabIndex={-1} data-page-path={"/leads/" + lead.id}>{name}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <LeadStage status={lead.status} />{lead.simulated && <Badge variant="outline">Sample lead</Badge>}
        </div>
        <p className="font-medium tabular-nums">{lead.phone ?? "No phone number"}</p>
        {page === 1 && activity === "all" && history[0]?.date && <p className="text-xs text-muted-foreground">Last activity · {workspaceTime.format(history[0].date)} IST</p>}
        </header>
        <section className="grid min-w-0 gap-1 rounded-xl border p-3" aria-label="Outbound calling">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-medium">Outbound</h3>
            <Badge variant={lead.voice === "opted_out" ? "destructive" : "secondary"} className="h-auto whitespace-normal">
              {voiceLabels[lead.voice]}
            </Badge>
          </div>
          {manageDnc && lead.phone && /^\+[1-9]\d{7,14}$/.test(lead.phone) && (
            lead.blockId && !canRemoveDoNotCall(access.role)
              ? <p className="text-xs text-muted-foreground">Only an owner or admin can remove this workspace block.</p>
              : !lead.blockId && lead.voice === "opted_out"
                ? <p className="text-xs text-muted-foreground">A previous opt-out or revoked voice consent blocks this number.</p>
                : <DoNotCallForm key={lead.blockId ?? lead.id} leadId={lead.id} expectedPhone={lead.phone} blockId={lead.blockId} />
          )}
        </section>
        {operator && <LeadEditor key={lead.updatedAt.toISOString()} id={lead.id} status={lead.status} version={lead.updatedAt.toISOString()}
          substage={lead.substage} owner={owner?.id ?? ""} members={members} email={lead.email} />}
        <h2 className="border-t pt-4 font-medium">Contact and acquisition</h2>
          <dl className="lead-details">
            {lead.campaignId && <div><dt>Attributed campaign</dt><dd><Link className="lead-link" href={"/campaigns/" + lead.campaignId}>{lead.campaignName}</Link></dd></div>}
            {fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
        </CardContent>
      </Card>
      {metadata?.contactImport && <Card size="sm"><CardHeader><CardTitle><h2>Import details</h2></CardTitle></CardHeader>
        <CardContent className="grid gap-3"><p className="break-words">{metadata.contactImport.filename} · {metadata.contactImport.sheet} · Row {metadata.contactImport.row}</p>
          <dl className="lead-details">{Object.entries(metadata.customFields ?? {}).map(([label, value]) =>
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></CardContent></Card>}
      {lead.runs.length > 0 && <Card size="sm"><CardHeader><CardTitle><h2>Campaign dry runs</h2></CardTitle></CardHeader>
        <CardContent><dl className="lead-details">{lead.runs.map((run) => <div key={run.id}>
          <dt><Link className="lead-link" href={"/campaigns/" + run.id}>{run.name}</Link></dt>
          <dd>{run.result ? voiceLabels[run.result as keyof typeof voiceLabels] ?? leadLabel(run.result) : "Awaiting check"}</dd>
          {run.simulation && <dd>{run.simulation}</dd>}
        </div>)}</dl></CardContent></Card>}
      </aside>
      <Timeline page={page} back={back} id={lead.id} history={history} filter={activity} operator={operator} artifacts={artifacts}
        canShare={canAccess(access.role, "calls:share", access.policy)} />
      </div>
    </>
  );
}

export default function Lead(props: Props) {
  return <Suspense fallback={<Loading />}><LeadDetails {...props} /></Suspense>;
}
