import { Suspense } from "react";
import Link from "next/link";
import { CaretRightIcon as ChevronRight } from "@phosphor-icons/react/dist/ssr/CaretRight";
import { HeadphonesIcon as Headphones } from "@phosphor-icons/react/dist/ssr/Headphones";
import { PhoneCallIcon as Phone } from "@phosphor-icons/react/dist/ssr/PhoneCall";
import { ArticleIcon as ScrollText } from "@phosphor-icons/react/dist/ssr/Article";
import { z } from "zod";
import { getAuthorizedWorkspace } from "@/lib/authorization";
import { canAccess } from "@/lib/workspace-policy";
import { listCalls } from "@/features/voice/call-records";
import { listQuery, directoryQuery, durationLabel, pageSize, workspaceTime, type DirectoryProps } from "@/lib/directory";
import { DirectoryPages, DirectorySearch } from "@/components/directory-tools";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { WorkspaceEmpty } from "@/components/workspace-empty";
import Loading from "../loading";

const kinds: Record<string, string> = { test: "Browser call", simulation: "Phone simulation", ivr: "IVR test", sample: "Sample call", production: "Production" };
const statuses = {
  unknown: "Unconfirmed",
  completed: "Completed", failed: "Failed", cancelled: "Cancelled", connecting: "Connecting",
  connected: "Connected", ending: "Ending", Expired: "Expired", "Result unavailable": "Result unavailable",
};

async function CallRecords({ searchParams }: DirectoryProps) {
  const access = await getAuthorizedWorkspace("workspace:view");
  if (!access) return <WorkspaceEmpty icon={<Phone weight="duotone" aria-hidden="true" />} title="Choose a workspace"
    description="Select a workspace to view its call history." />;
  const artifacts = canAccess(access.role, "calls:artifacts", access.policy);
  const params = await searchParams;
  const { q, page, choice } = directoryQuery(params);
  const agent = z.uuid().safeParse(params.agent).data;
  const values = { q, kind: choice("kind", kinds), status: choice("status", statuses) };
  const filters = { ...values, agent: agent ?? "" };
  const rows = await listCalls(access.organizationId, page, filters, artifacts);
  const filtered = Object.values(filters).some(Boolean) || page > 1;

  return <Card><CardContent className="grid min-w-0 gap-4">
    <DirectorySearch path="/calls" placeholder="Search agent, lead, campaign or outcome" values={values}
      fixed={agent ? { agent } : {}} filters={[
        { name: "kind", label: "All call types", options: kinds },
        { name: "status", label: "All statuses", options: statuses },
      ]} />
    {agent && <p className="text-sm text-muted-foreground">Showing calls for the selected agent. <Link className="lead-link" href="/calls">Show all calls</Link></p>}
    {!rows.length ? <WorkspaceEmpty icon={<Phone weight="duotone" aria-hidden="true" />} title={filtered ? "No matching calls" : "No calls yet"}
      description={filtered ? "Clear the filters to review all calls." : "Your first browser call will appear here."} /> :
      <ul aria-label="Workspace call history" className="directory-rows">
        {rows.slice(0, pageSize).map((call) => <li key={call.id} id={call.id} tabIndex={-1} className="call-row">
          <div className="grid min-w-0 gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold [overflow-wrap:anywhere]">{call.name ?? "Unassigned"}</span>
              <Badge variant="outline">{kinds[call.kind]}</Badge>
            </div>
            {(call.lead || call.campaign) && <p className="text-sm">{[call.lead, call.campaign].filter(Boolean).join(" · ")}</p>}
            {call.date && <time dateTime={call.date.toISOString()} className="text-xs text-muted-foreground">{workspaceTime.format(call.date)} IST</time>}
          </div>
          <div className="grid min-w-0 gap-1">
            <div className="flex items-center gap-2">
              <Badge variant={call.status === "completed" ? "secondary" : "outline"} className="capitalize">{call.status}</Badge>
              {call.duration !== null && <span className="tabular-nums">{durationLabel(call.duration)}</span>}
            </div>
            {call.outcome && <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{call.outcome}</p>}
            {call.status === "Result unavailable" && <p className="text-xs text-muted-foreground">No final result received.</p>}
          </div>
          {<div className="flex items-center gap-3">
            {call.recording && <Headphones weight="duotone" role="img" aria-label="Recording available" className="size-4" />}
            {call.transcript && <ScrollText weight="duotone" role="img" aria-label="Transcript available" className="size-4" />}
            <Link className="directory-name mobile-tap inline-flex items-center" href={"/calls/" + call.id + listQuery("calls", params)}>
              Details<ChevronRight weight="bold" aria-hidden="true"  className="size-4" />
            </Link>
          </div>}
        </li>)}
      </ul>}
    <DirectoryPages path="/calls" values={filters} page={page} more={rows.length > pageSize} label="Call pages" />
  </CardContent></Card>;
}

export default function Calls(props: DirectoryProps) {
  return <>
    <header className="page-heading">
      <h1 tabIndex={-1} data-page-path="/calls">Calls</h1>
      <p>Review outcomes, recordings and transcripts. Browser calls stay separate from campaign metrics.</p>
    </header>
    <Suspense fallback={<Loading />}><CallRecords {...props} /></Suspense>
  </>;
}
