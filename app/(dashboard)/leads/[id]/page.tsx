import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeftIcon as ArrowLeft } from "@phosphor-icons/react/dist/ssr/ArrowLeft";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getAuthorizedWorkspace } from "@/lib/authorization";
import { DoNotCallForm } from "@/features/leads/do-not-call-form";
import { getLead } from "@/features/leads/data";
import { leadLabel, LeadStage } from "@/features/leads/lead-table";
import { voiceLabels } from "@/features/leads/filters";
import { z } from "zod";
import Loading from "../../loading";

type Props = { params: Promise<{ id: string }> };

async function LeadDetails({ params }: Props) {
  const { id } = await params;
  const [lead, operator] = await Promise.all([getLead(id), getAuthorizedWorkspace("campaigns:manage")]);
  if (!lead) notFound();
  const name = [lead.firstName, lead.lastName].filter(Boolean).join(" ");
  const received = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(lead.createdAt);
  const metadata = z.object({
    customFields: z.record(z.string(), z.string()).optional().catch(undefined),
    contactImport: z.object({ filename: z.string(), sheet: z.string(), row: z.number() }).optional().catch(undefined),
  }).safeParse(lead.metadata).data;
  const fields = [
    ["Outbound dry run", voiceLabels[lead.voice]], ["Lead score", lead.score?.toString() ?? "Unscored"],
    ["Product interest", leadLabel(lead.product)], ["Acquisition source", leadLabel(lead.source)],
    ["Received", received], ["Email", lead.email ?? "—"], ["Phone", lead.phone ?? "—"],
    ["Preferred language", lead.preferredLanguage ?? "—"],
  ];

  return (
    <>
      <header className="page-heading">
        <Button asChild variant="outline" size="sm" className="mb-3">
          <Link href="/leads"><ArrowLeft weight="bold" aria-hidden="true" data-icon="inline-start" /> Back to leads</Link>
        </Button>
        <h1 tabIndex={-1} data-page-path={"/leads/" + lead.id}>{name}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <LeadStage status={lead.status} />{lead.simulated && <Badge variant="outline">Sample lead</Badge>}
        </div>
      </header>
      <Card>
        <CardHeader><CardTitle><h2>Contact and acquisition</h2></CardTitle></CardHeader>
        <CardContent>
          <dl className="lead-details">
            {lead.campaignId && <div><dt>Attributed campaign</dt><dd><Link className="lead-link" href={"/campaigns/" + lead.campaignId}>{lead.campaignName}</Link></dd></div>}
            {fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
          {operator && lead.phone && /^\+[1-9]\d{7,14}$/.test(lead.phone) && lead.voice !== "opted_out" &&
            <DoNotCallForm key={lead.id} leadId={lead.id} expectedPhone={lead.phone} />}
        </CardContent>
      </Card>
      {metadata?.contactImport && <Card className="mt-4"><CardHeader><CardTitle><h2>Import details</h2></CardTitle></CardHeader>
        <CardContent className="grid gap-3"><p className="break-words">{metadata.contactImport.filename} · {metadata.contactImport.sheet} · Row {metadata.contactImport.row}</p>
          <dl className="lead-details">{Object.entries(metadata.customFields ?? {}).map(([label, value]) =>
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></CardContent></Card>}
      {lead.runs.length > 0 && <Card className="mt-4"><CardHeader><CardTitle><h2>Campaign dry runs</h2></CardTitle></CardHeader>
        <CardContent><dl className="lead-details">{lead.runs.map((run) => <div key={run.id}>
          <dt><Link className="lead-link" href={"/campaigns/" + run.id}>{run.name}</Link></dt>
          <dd>{run.result ? voiceLabels[run.result as keyof typeof voiceLabels] ?? leadLabel(run.result) : "Awaiting check"}</dd>
          {run.simulation && <dd>{run.simulation}</dd>}
        </div>)}</dl></CardContent></Card>}
    </>
  );
}

export default function Lead(props: Props) {
  return <Suspense fallback={<Loading />}><LeadDetails {...props} /></Suspense>;
}
