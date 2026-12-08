import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { LeadSummary } from "@/features/leads/data";

const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

export function leadLabel(value: string | null) {
  if (!value) return "—";
  return value[0].toUpperCase() + value.slice(1).replaceAll("_", " ");
}

export function LeadStage({ status }: { status: string }) {
  const needsAttention = status === "unreachable" || status === "opted_out" || status === "not_interested";
  const complete = status === "onboarding_completed";
  return (
    <Badge variant={needsAttention ? "outline" : complete ? "default" : "secondary"} className="lead-stage">
      {leadLabel(status)}
    </Badge>
  );
}

export function LeadTable({ records, labelledBy }: { records: LeadSummary[]; labelledBy: string }) {
  return (
    <div className="lead-table-frame">
      <Table aria-labelledby={labelledBy} className="lead-table">
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Lead</TableHead>
            <TableHead scope="col">Stage</TableHead>
            <TableHead scope="col">Received</TableHead>
            <TableHead scope="col" className="lead-table-extra">Product</TableHead>
            <TableHead scope="col" className="lead-table-extra">Source</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {records.map((lead) => (
            <TableRow key={lead.id}>
              <TableHead scope="row">
                <Link className="lead-link" href={"/leads/" + lead.id}>
                  {[lead.firstName, lead.lastName].filter(Boolean).join(" ")}
                </Link>
                {lead.simulated && <Badge variant="outline" className="sample-badge">Sample</Badge>}
              </TableHead>
              <TableCell><LeadStage status={lead.status} /></TableCell>
              <TableCell><time dateTime={lead.createdAt.toISOString()}>{dateFormat.format(lead.createdAt)}</time></TableCell>
              <TableCell className="lead-table-extra">{leadLabel(lead.product)}</TableCell>
              <TableCell className="lead-table-extra">{leadLabel(lead.source)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
