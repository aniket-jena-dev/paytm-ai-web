import { ProhibitIcon as Ban } from "@phosphor-icons/react/dist/ssr/Prohibit";
import { CheckIcon as Check } from "@phosphor-icons/react/dist/ssr/Check";
import { PhoneXIcon as PhoneMissed } from "@phosphor-icons/react/dist/ssr/PhoneX";
import { ReturnToLead } from "./return-to-lead";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { getLeadPage } from "./data";
import { voiceLabels } from "./filters";
import { leadLabel, LeadStage } from "./lead-table";

type Lead = NonNullable<Awaited<ReturnType<typeof getLeadPage>>>["records"][number];
const shortDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

function Contact({ lead, query }: { lead: Lead; query: string }) {
  return <>
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
      <Link className="lead-link font-medium [overflow-wrap:anywhere]" href={"/leads/" + lead.id + query}>
        {[lead.firstName, lead.lastName].filter(Boolean).join(" ")}
      </Link>
      {lead.simulated && <Badge variant="outline">Sample</Badge>}
    </div>
    <div className="text-xs font-normal text-muted-foreground [overflow-wrap:anywhere]">
      {lead.phone && <p>{lead.phone}</p>}
      {lead.email && <p>{lead.email}</p>}
      {!lead.phone && !lead.email && <p>No contact details</p>}
    </div>
  </>;
}

function OutboundStatus({ status }: { status: Lead["voice"] }) {
  const Icon = status === "eligible" ? Check : status === "opted_out" ? Ban : PhoneMissed;
  return <Badge variant={status === "eligible" ? "secondary" : "outline"} className="h-auto max-w-full whitespace-normal">
    <Icon weight="duotone" aria-hidden="true" data-icon="inline-start" />{voiceLabels[status]}
  </Badge>;
}

export function DirectoryTable({ records, query }: { records: Lead[]; query: string }) {
  return <div className="@container/results min-w-0">
    <ReturnToLead />
    <ul aria-label="Matching leads" className="divide-y border-t @3xl/results:hidden">
      {records.map((lead) => <li data-lead={lead.id} tabIndex={-1} key={lead.id} className="grid min-w-0 gap-2 py-3">
        <Contact query={query} lead={lead} />
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <LeadStage status={lead.status} />
          <OutboundStatus status={lead.voice} />
          {lead.score !== null && <span className="text-xs text-muted-foreground">Score {lead.score}</span>}
        </div>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">
          {lead.product && <span>{leadLabel(lead.product)}</span>}
          {lead.source && <span>{leadLabel(lead.source)}</span>}
          <time dateTime={lead.createdAt.toISOString()}>{shortDate.format(lead.createdAt)}</time>
        </div>
      </li>)}
    </ul>
    <div className="hidden @3xl/results:block">
      <Table aria-label="Matching leads" className="table-fixed">
        <TableHeader><TableRow>
          <TableHead scope="col" className="w-[28%]">Contact</TableHead>
          <TableHead scope="col" className="w-[19%]">Stage</TableHead>
          <TableHead scope="col" className="w-[23%] whitespace-normal">Outbound dry run</TableHead>
          <TableHead scope="col" className="w-[18%]">Acquisition</TableHead>
          <TableHead scope="col">Received</TableHead>
        </TableRow></TableHeader>
        <TableBody>{records.map((lead) => <TableRow data-lead={lead.id} tabIndex={-1} key={lead.id}>
          <TableHead scope="row" className="whitespace-normal"><Contact query={query} lead={lead} /></TableHead>
          <TableCell><LeadStage status={lead.status} />{lead.score !== null && <p className="text-xs text-muted-foreground">Score {lead.score}</p>}</TableCell>
          <TableCell><OutboundStatus status={lead.voice} /></TableCell>
          <TableCell className="whitespace-normal [overflow-wrap:anywhere]">
            {leadLabel(lead.product)}<p className="text-xs text-muted-foreground">{leadLabel(lead.source)}</p>
          </TableCell>
          <TableCell><time dateTime={lead.createdAt.toISOString()}>{shortDate.format(lead.createdAt)}</time></TableCell>
        </TableRow>)}</TableBody>
      </Table>
    </div>
  </div>;
}
