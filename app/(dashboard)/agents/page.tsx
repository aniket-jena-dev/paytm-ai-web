import Link from "next/link";
import { Suspense } from "react";
import { Bot, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { WorkspaceEmpty } from "@/components/workspace-empty";
import { listAgents } from "@/features/voice/agents";
import { voiceAdmin } from "@/features/voice/server";
import Loading from "../loading";

async function AgentsContent() {
  const workspace = await voiceAdmin();
  if (!workspace) return <WorkspaceEmpty icon={<Bot />} title="Agent management is restricted"
    description="Select a workspace where you are an owner or admin." />;

  const agents = await listAgents(workspace.id);
  const create = <Button asChild><Link href="/agents/new"><Plus data-icon="inline-start" /> New agent</Link></Button>;
  if (!agents.length) {
    return <WorkspaceEmpty icon={<Bot />} title="No voice agents yet"
      description="Create an agent draft to configure and test its voice.">{create}</WorkspaceEmpty>;
  }

  return (
    <Card>
      <CardHeader><CardTitle><h2>Saved agents</h2></CardTitle>{create}</CardHeader>
      <CardContent>
        <ul className="divide-y">
          {agents.map((agent) => (
            <li key={agent.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 py-3">
              <Link href={"/agents/" + agent.id} className="lead-link break-all">{agent.name}</Link>
              <Badge variant="secondary">{agent.status === "published" ? "Published" : "Draft"}</Badge>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

export default function Agents() {
  return (
    <>
      <header className="page-heading">
        <h1 tabIndex={-1} data-page-path="/agents">AI Agents</h1>
        <p>Configure, test, and publish voice agents for this workspace.</p>
      </header>
      <Suspense fallback={<Loading />}><AgentsContent /></Suspense>
    </>
  );
}
