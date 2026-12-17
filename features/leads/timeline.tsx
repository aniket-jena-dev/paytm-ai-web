import Link from "next/link";
import { PhoneCallIcon } from "@phosphor-icons/react/dist/ssr/PhoneCall";
import { NotePencilIcon } from "@phosphor-icons/react/dist/ssr/NotePencil";
import { ArrowsLeftRightIcon } from "@phosphor-icons/react/dist/ssr/ArrowsLeftRight";
import { UserPlusIcon } from "@phosphor-icons/react/dist/ssr/UserPlus";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RecordingPlayer } from "@/features/voice/recording-player";
import { RecordingActions } from "@/features/voice/recording-actions";
import { LeadTranscript } from "@/features/voice/transcript";
import { durationLabel, workspaceTime } from "@/lib/directory";
import { LeadNote } from "./lead-editor";
import type { leadHistory } from "./activity";

type History = Awaited<ReturnType<typeof leadHistory>>;
type Call = Extract<History[number], { call: unknown }>["call"];
const labels: Record<string, string> = { created: "Lead created", stage: "Stage changed", owner: "Owner changed",
  contact: "Contact updated", note: "Note", conversion: "Conversion", suppressed: "Do Not Call" };
const filters: Record<string,string> = { all: "All", call: "Calls", note: "Notes", stage: "Stage changes", owner: "Ownership", suppressed: "Do Not Call", created: "Lead created" };

function CallDetails({ call, canShare, artifacts }: { call: Call; canShare: boolean; artifacts: boolean }) {
  const agent = call.agent ?? "Agent";
  const src = "/api/voice/recordings/" + call.id;
  const actions = <RecordingActions id={call.id} agent={agent} turns={call.turns} recorded={call.recorded}
    canShare={canShare} sharing={Boolean(call.sharing)} />;
  return <div className="grid min-w-0 gap-3">
    <p className="text-xs text-muted-foreground">{[call.agent, call.campaign, call.status, call.duration != null && durationLabel(call.duration)].filter(Boolean).join(" · ")}</p>
    {artifacts && call.summary && <div className="rounded-xl bg-muted p-3"><h4 className="mb-1 text-xs font-semibold">Call summary</h4>{call.summary}</div>}
    {artifacts && (call.recorded ? <div className="rounded-xl bg-muted p-3">
      <RecordingPlayer turns={call.turns} src={src} label={agent} seconds={call.duration ?? 0} actions={actions} />
    </div> : <>{call.turns && actions}<p className="text-xs text-muted-foreground">Recording unavailable</p></>)}
    {artifacts && call.turns && <LeadTranscript agent={agent} turns={call.turns} seconds={call.duration ?? 0} src={call.recorded ? src : undefined} />}
  </div>;
}

export function Timeline({ id, back, page, history, filter, operator, artifacts, canShare }: {
  id: string; back: string; page: number; history: History; filter?: string; operator: boolean; artifacts: boolean; canShare: boolean;
}) {
  const selected = filter && Object.hasOwn(filters, filter) ? filter : "all";
  const events = history.slice(0, 20);
  const href = (key: string, n: number) => "/leads/" + id + back + (back ? "&" : "?") + "activity=" + key + "&history=" + n;
  return <Card className="min-w-0">
    <CardHeader><CardTitle className="flex items-center gap-2"><h2>Activity history</h2><Badge variant="secondary">{events.length}</Badge></CardTitle>
      <nav aria-label="Filter activity" className="mt-2 flex flex-wrap gap-1">
        {Object.entries(filters).map(([key, label]) => <Button key={key} asChild size="sm" variant={key === selected ? "secondary" : "ghost"}>
          <Link scroll={false} aria-current={selected === key ? "page" : undefined} href={href(key, 1)}>{label}</Link>
        </Button>)}
      </nav>
    </CardHeader>
    <CardContent className="grid min-w-0 gap-5">
      {!events.length && <p className="text-sm text-muted-foreground">No matching activity yet.</p>}
      <ol className="grid min-w-0 gap-5">{events.map(event => {
        const call = "call" in event ? event.call : undefined;
        const Icon = call ? PhoneCallIcon : event.kind === "created" ? UserPlusIcon : event.kind === "note" ? NotePencilIcon : ArrowsLeftRightIcon;
        return <li key={event.id} className="relative grid min-w-0 grid-cols-[2rem_minmax(0,1fr)] gap-3 before:absolute before:top-8 before:-bottom-5 before:left-4 before:border-l last:before:hidden">
          <span className="grid size-8 place-items-center rounded-full bg-secondary text-secondary-foreground"><Icon weight="duotone" size={17} aria-hidden="true" /></span>
          <div className="grid gap-1.5 pt-1 [overflow-wrap:anywhere]">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <h3 className="font-semibold">{call ? (call.type === "ivr_test" ? "IVR test" : call.simulated ? "Simulated call" : call.direction === "inbound" ? "Inbound call" : "Outbound call") : labels[event.kind]}</h3>
              {event.date && <time className="text-xs text-muted-foreground" dateTime={event.date.toISOString()}>{workspaceTime.format(event.date)} IST</time>}
            </div>
            {"actor" in event && event.actor && <p className="text-xs text-muted-foreground">{event.actor}</p>}
            {event.detail && <p className="whitespace-pre-wrap">{event.detail}</p>}
            {call && <CallDetails call={call} canShare={canShare} artifacts={artifacts} />}
          </div>
        </li>;
      })}</ol>
      {(page > 1 || history.length > 20) && <nav aria-label="Activity pages" className="flex gap-4">
        {page > 1 && <Link className="lead-link" href={href(selected, page-1)}>Newer</Link>}
        {history.length > 20 && <Link className="lead-link" href={href(selected, page+1)}>Older</Link>}
      </nav>}
      {operator && <LeadNote id={id} />}
    </CardContent>
  </Card>;
}
