import Link from "next/link";
import { ListFilter } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { getLeadPage } from "./data";
import { type AudienceFilters, voiceLabels } from "./filters";
import { leadLabel, LeadStage } from "./lead-table";

type Page = NonNullable<Awaited<ReturnType<typeof getLeadPage>>>;
const shortDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

export function DirectoryFilters({ data, filters, sort }: { data: Page; filters: AudienceFilters; sort: string }) {
  const choices = (values: string[]) => values.map((value) => [value, leadLabel(value)]);
  const batchOptions = data.batches.map((b) => [b.id, b.name + " · " + shortDate.format(b.createdAt)]);
  if (filters.batch && !batchOptions.some(([id]) => id === filters.batch)) batchOptions.push([filters.batch, "Selected import"]);
  const groups: [keyof AudienceFilters, string, string[][]][] = [
    ["stage", "Stage", choices(data.stages)], ["product", "Product", choices(data.products)],
    ["source", "Source", choices(data.sources)], ["voice", "Outbound dry run", Object.entries(voiceLabels).filter(([key]) => key !== "no_voice_consent" || filters.voice === key)],
    ["batch", "Import batch", batchOptions], ["campaign", "Attributed campaign", data.attributed.map((item) => [item.id, item.name])],
  ];
  return <form action="/leads" className="grid gap-3 border-b pb-4">
    <Field><FieldLabel htmlFor="lead-search">Search leads</FieldLabel>
      <Input id="lead-search" type="search" name="q" maxLength={160} defaultValue={filters.q}
        placeholder="Name, phone number or email" /></Field>
    <FieldGroup className="grid grid-cols-2 gap-3 lg:grid-cols-3">
      {groups.map(([key, label, options]) => <Field key={key}><FieldLabel htmlFor={"lead-" + key}>{label}</FieldLabel>
        <select className="h-10 w-full min-w-0 rounded-lg border border-control bg-card px-2 text-sm"
          id={"lead-" + key} name={key} defaultValue={filters[key] ?? ""}>
          <option value="">All</option>
          {options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
        </select></Field>)}
      {(["from", "to"] as const).map((key) => <Field key={key}><FieldLabel htmlFor={"lead-" + key}>{key === "from" ? "Received from (IST)" : "Received through (IST)"}</FieldLabel>
        <Input type="date" id={"lead-" + key} name={key} defaultValue={filters[key]} /></Field>)}
      <Field><FieldLabel htmlFor="lead-sort">Sort by</FieldLabel>
        <select className="h-10 rounded-lg border border-control bg-card px-2 text-sm" id="lead-sort" name="sort" defaultValue={sort}>
          <option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="score">Highest score</option>
        </select></Field>
    </FieldGroup>
    <div className="flex items-center gap-2"><Button size="sm" type="submit" variant="secondary">
      <ListFilter data-icon="inline-start" />Apply filters</Button>
      {(!!Object.keys(filters).length || sort !== "newest") && <Button size="sm" variant="ghost" asChild><Link href="/leads">Clear filters</Link></Button>}
    </div>
  </form>;
}

export function DirectoryTable({ records }: { records: Page["records"] }) {
  return <Table aria-label="Matching leads"><TableHeader><TableRow>
    {["Contact", "Stage", "Outbound dry run", "Acquisition", "Received"].map((title) => <TableHead key={title}>{title}</TableHead>)}
  </TableRow></TableHeader><TableBody>{records.map((lead) =>
    <TableRow key={lead.id}>
      <TableHead scope="row" className="max-w-64 whitespace-normal">
        <Link className="lead-link" href={"/leads/" + lead.id}>{[lead.firstName, lead.lastName].filter(Boolean).join(" ")}</Link>
        {lead.simulated && <Badge variant="outline" className="ml-1">Sample</Badge>}
        <p className="break-all text-xs font-normal text-muted-foreground">{[lead.phone, lead.email].filter(Boolean).join(" · ") || "No contact details"}</p>
      </TableHead>
      <TableCell><LeadStage status={lead.status} />{lead.score !== null && <p className="text-xs text-muted-foreground">Score {lead.score}</p>}</TableCell>
      <TableCell><Badge variant={lead.voice === "eligible" ? "secondary" : "outline"}>{voiceLabels[lead.voice]}</Badge></TableCell>
      <TableCell>{leadLabel(lead.product)}<p className="text-xs text-muted-foreground">{leadLabel(lead.source)}</p></TableCell>
      <TableCell>{shortDate.format(lead.createdAt)}</TableCell>
    </TableRow>)}</TableBody></Table>;
}
