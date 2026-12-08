import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getLead } from "@/features/leads/data";
import { leadLabel, LeadStage } from "@/features/leads/lead-table";
import Loading from "../../loading";

type Props = { params: Promise<{ id: string }> };

async function LeadDetails({ params }: Props) {
  const { id } = await params;
  const lead = await getLead(id);
  if (!lead) notFound();
  const name = [lead.firstName, lead.lastName].filter(Boolean).join(" ");
  const received = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(lead.createdAt);
  const fields = [
    ["Product interest", leadLabel(lead.product)], ["Acquisition source", leadLabel(lead.source)],
    ["Received", received], ["Email", lead.email ?? "—"], ["Phone", lead.phone ?? "—"],
    ["Preferred language", lead.preferredLanguage ?? "—"],
  ];

  return (
    <>
      <header className="page-heading">
        <Button asChild variant="outline" size="sm" className="mb-3">
          <Link href="/leads"><ArrowLeft data-icon="inline-start" /> Back to leads</Link>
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
            {fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
        </CardContent>
      </Card>
    </>
  );
}

export default function Lead(props: Props) {
  return <Suspense fallback={<Loading />}><LeadDetails {...props} /></Suspense>;
}
