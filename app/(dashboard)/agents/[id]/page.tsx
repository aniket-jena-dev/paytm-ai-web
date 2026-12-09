import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AgentEditor } from "@/features/voice/agent-editor";
import { findAgent, savedConfig, versionsFor } from "@/features/voice/agents";
import { getVoicePresets, voiceAdmin, voiceService } from "@/features/voice/server";
import Loading from "../../loading";

type Props = { params: Promise<{ id: string }> };

async function Editor({ params }: Props) {
  const workspace = await voiceAdmin();
  const { id } = await params;
  if (!workspace || (id !== "new" && !z.uuid().safeParse(id).success)) notFound();
  const agent = id === "new" ? undefined : await findAgent(workspace.id, id);
  if (id !== "new" && !agent) notFound();
  const config = agent && savedConfig(agent);
  const service = voiceService();
  const [versions, presets] = await Promise.all([
    agent ? versionsFor(workspace.id, agent.id) : [],
    service && getVoicePresets(service),
  ]);

  return (
    <div className="grid gap-4">
      <header className="page-heading">
        <Button asChild size="sm" variant="outline" className="mb-3">
          <Link href="/agents"><ArrowLeft data-icon="inline-start" /> Back to agents</Link>
        </Button>
        <h1 tabIndex={-1} data-page-path={"/agents/" + id}>{agent?.name ?? "New agent"}</h1>
      </header>
      <AgentEditor key={id} id={agent?.id} initial={config?.success ? config.data : agent && {
        name: agent.name, systemPrompt: agent.systemPrompt ?? "",
      }} serviceState={!service ? "unconfigured" : presets ? "reachable" : "unavailable"} presets={presets ?? undefined} />
      {versions.length > 0 && (
        <Card>
          <CardHeader><CardTitle><h2>Published history</h2></CardTitle></CardHeader>
          <CardContent>
            <ul className="grid gap-2">{versions.map((revision) => (
              <li key={revision.version} className="flex justify-between gap-2">
                <span>Revision {revision.version}</span>
                <time dateTime={revision.createdAt.toISOString()} className="text-muted-foreground">
                  {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(revision.createdAt)}
                </time>
              </li>
            ))}</ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function AgentPage(props: Props) {
  return <Suspense fallback={<Loading />}><Editor {...props} /></Suspense>;
}
