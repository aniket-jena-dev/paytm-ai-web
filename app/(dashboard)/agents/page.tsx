import Link from "next/link";
import { Suspense } from "react";
import { EqualizerIcon as AudioLines } from "@phosphor-icons/react/dist/ssr/Equalizer";
import { RobotIcon as Bot } from "@phosphor-icons/react/dist/ssr/Robot";
import { ClockCounterClockwiseIcon as History } from "@phosphor-icons/react/dist/ssr/ClockCounterClockwise";
import { MicrophoneIcon as Mic } from "@phosphor-icons/react/dist/ssr/Microphone";
import { PlusIcon as Plus } from "@phosphor-icons/react/dist/ssr/Plus";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DirectoryPages, DirectorySearch } from "@/components/directory-tools";
import { WorkspaceEmpty } from "@/components/workspace-empty";
import { listAgents } from "@/features/voice/agents";
import { voiceAdmin } from "@/features/voice/server";
import { directoryQuery, pageSize, workspaceTime, type DirectoryProps } from "@/lib/directory";
import Loading from "../loading";

const statuses = { draft: "Draft", published: "Published" };
const languages: Record<string, string> = { "en-hi": "English + Hindi", "en-IN": "English (India)", "hi-IN": "Hindi", "en-US": "English (US)" };

async function AgentsContent({ searchParams }: DirectoryProps) {
  const workspace = await voiceAdmin();
  if (!workspace) return <WorkspaceEmpty icon={<Bot weight="duotone" aria-hidden="true" />} title="Agent management is restricted"
    description="Select a workspace where you are an owner or admin." />;

  const { q, choice, page } = directoryQuery(await searchParams);
  const status = choice("status", statuses);
  const agents = await listAgents(workspace.id, q, status, page);
  const filtered = !!(q || status || page > 1);
  return <>
    <header className="page-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 tabIndex={-1} data-page-path="/agents">AI Agents</h1>
        <Button asChild className="mobile-tap"><Link href="/agents/new"><Plus weight="bold" aria-hidden="true" data-icon="inline-start" />New agent</Link></Button>
      </div>
      <p>Talk to an agent before publishing a revision for campaigns.</p>
    </header>
    <Card>
      <CardContent className="grid min-w-0 gap-4">
        <DirectorySearch path="/agents" placeholder="Search by agent, provider or model" values={{ q, status }}
          filters={[{ name: "status", label: "All statuses", options: statuses }]} />
        {!agents.length ? <WorkspaceEmpty icon={<Bot weight="duotone" aria-hidden="true" />} title={filtered ? "No matching agents" : "No voice agents yet"}
          description={filtered ? "Clear the search or change the status." : "Start from a sample prompt or create a new agent."}>
          <Link className="lead-link" href={filtered ? "/agents" : "/agents/new?template=meera"}>{filtered ? "Show all agents" : "Start a Meera draft"}</Link>
        </WorkspaceEmpty> :
        <ul className="directory-rows" aria-label="Saved agents">
          {agents.slice(0, pageSize).map((agent) => (
            <li key={agent.id} className="agent-row">
              <div className="flex min-w-0 items-start gap-3">
                <span className="directory-icon"><AudioLines weight="duotone" aria-hidden="true"  /></span>
                <div className="grid min-w-0 gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={"/agents/" + agent.id} className="directory-name">{agent.name}</Link>
                    <Badge variant={agent.status === "published" ? "secondary" : "outline"}>
                      {agent.status === "published" ? "Published" : "Draft"}{agent.revision && (agent.status === "published" ? " v" : " on v") + agent.revision}
                    </Badge>
                  </div>
                  <time className="text-xs text-muted-foreground" dateTime={agent.updatedAt.toISOString()}>Updated {workspaceTime.format(agent.updatedAt)} IST</time>
                </div>
              </div>
              <div className="grid gap-1 [overflow-wrap:anywhere]">
                <span>{agent.language && (languages[agent.language] ?? agent.language)}{agent.provider && <span className="capitalize"> · {agent.provider}</span>}</span>
                <span className="text-xs text-muted-foreground">{agent.model ?? "Finish voice setup"}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="ghost" className="mobile-tap"><Link href={"/calls?agent=" + agent.id}><History weight="duotone" aria-hidden="true" data-icon="inline-start" />Calls</Link></Button>
                <Button asChild variant="outline" className="mobile-tap"><Link href={"/agents/" + agent.id + "#test-" + agent.id}><Mic weight="duotone" aria-hidden="true" data-icon="inline-start" />Browser call</Link></Button>
              </div>
            </li>
          ))}
        </ul>}
        <DirectoryPages path="/agents" values={{ q, status }} page={page} more={agents.length > pageSize} label="Agent pages" />
      </CardContent>
    </Card>
  </>;
}

export default function Agents(props: DirectoryProps) {
  return <Suspense fallback={<Loading />}><AgentsContent {...props} /></Suspense>;
}
