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
      <Link prefetch={false} className="lead-link font-medium [overflow-wrap:anywhere]" href={"/leads/" + lead.id + query}>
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
  return <Badge variant={status === "eligible" ? "secondary" : status === "opted_out" ? "destructive" : "outline"}
    className="h-auto max-w-full whitespace-normal">
    <Icon weight="duotone" aria-hidden="true" data-icon="inline-start" />{voiceLabels[status]}
  </Badge>;
}

function Campaign({ lead }: { lead: Lead }) {
  return lead.campaignId ? <Link prefetch={false} className="lead-link" href={"/campaigns/" + lead.campaignId}>
    {lead.campaignName}
  </Link> : <span className="text-muted-foreground">—</span>;
}

export function DirectoryTable({ records, query }: { records: Lead[]; query: string }) {
  return <div className="@container/results min-w-0">
    <ReturnToLead />
    <ul aria-label="Matching leads" className="divide-y border-t @3xl/results:hidden">
      {records.map((lead) => <li data-lead={lead.id} tabIndex={-1} key={lead.id} className="grid min-w-0 gap-2 py-3">
        <Contact query={query} lead={lead} />
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <LeadStage status={lead.status} />
          {lead.substage && <span className="text-xs [overflow-wrap:anywhere]">{lead.substage}</span>}
          <OutboundStatus status={lead.voice} />
          {lead.score !== null && <span className="text-xs text-muted-foreground">Score {lead.score}</span>}
        </div>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">
          {lead.product && <span>{leadLabel(lead.product)}</span>}
          {lead.source && <span>{leadLabel(lead.source)}</span>}
          <time dateTime={lead.createdAt.toISOString()}>{shortDate.format(lead.createdAt)}</time>
        </div>
        <dl className="grid grid-cols-2 gap-2 text-xs [overflow-wrap:anywhere]">
          <div><dt className="text-muted-foreground">Owner</dt><dd>{lead.owner ?? "Unassigned"}</dd></div>
          <div><dt className="text-muted-foreground">Campaign</dt><dd><Campaign lead={lead} /></dd></div>
        </dl>
      </li>)}
    </ul>
    <div className="hidden @3xl/results:block">
      <Table aria-label="Matching leads" className="table-fixed [overflow-wrap:anywhere] [&_td]:px-2 [&_td]:whitespace-normal [&_th]:px-2 [&_th]:whitespace-normal">
        <TableHeader><TableRow>
          <TableHead scope="col" className="w-[22%] @min-[60rem]/results:w-[19%]">Contact</TableHead>
          <TableHead scope="col" className="w-[15%] @min-[60rem]/results:w-[13%]">Stage</TableHead>
          <TableHead scope="col" className="hidden w-[7%] @min-[60rem]/results:table-cell">Score</TableHead>
          <TableHead scope="col">Product</TableHead>
          <TableHead scope="col" className="hidden @min-[60rem]/results:table-cell">Source</TableHead>
          <TableHead scope="col">Owner</TableHead>
          <TableHead scope="col">Campaign</TableHead>
          <TableHead scope="col" className="w-[16%] @min-[60rem]/results:w-[14%]">Outbound</TableHead>
          <TableHead scope="col" className="w-[12%] @min-[60rem]/results:w-[10%]">Received</TableHead>
        </TableRow></TableHeader>
        <TableBody>{records.map((lead) => <TableRow data-lead={lead.id} tabIndex={-1} key={lead.id}>
          <TableHead scope="row" className="py-3"><Contact query={query} lead={lead} /></TableHead>
          <TableCell>
            <LeadStage status={lead.status} />
            {lead.substage && <p className="text-xs text-muted-foreground">{lead.substage}</p>}
            {lead.score !== null && <p className="text-xs text-muted-foreground @min-[60rem]/results:hidden">Score {lead.score}</p>}
          </TableCell>
          <TableCell className="hidden tabular-nums @min-[60rem]/results:table-cell">{lead.score ?? "—"}</TableCell>
          <TableCell>
            {leadLabel(lead.product)}
            {lead.source && <p className="text-xs text-muted-foreground @min-[60rem]/results:hidden">{leadLabel(lead.source)}</p>}
          </TableCell>
          <TableCell className="hidden @min-[60rem]/results:table-cell">{leadLabel(lead.source)}</TableCell>
          <TableCell>{lead.owner ?? <span className="text-muted-foreground">Unassigned</span>}</TableCell>
          <TableCell><Campaign lead={lead} /></TableCell>
          <TableCell><OutboundStatus status={lead.voice} /></TableCell>
          <TableCell><time dateTime={lead.createdAt.toISOString()}>{shortDate.format(lead.createdAt)}</time></TableCell>
        </TableRow>)}</TableBody>
      </Table>
    </div>
  </div>;
}
