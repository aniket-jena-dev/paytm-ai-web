import { readFile } from "node:fs/promises";
import { join } from "node:path";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeftIcon as ArrowLeft } from "@phosphor-icons/react/dist/ssr/ArrowLeft";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AgentEditor } from "@/features/voice/agent-editor";
import { findAgent, savedConfig, versionsFor } from "@/features/voice/agents";
import { getVoicePresets, voiceAdmin, voiceService } from "@/features/voice/server";
import Loading from "../../loading";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ template?: string }> };

async function Editor({ params, searchParams }: Props) {
  const workspace = await voiceAdmin();
  const { id } = await params;
  if (!workspace || (id !== "new" && !z.uuid().safeParse(id).success)) notFound();
  const service = voiceService();
  const [agent, versions, presets] = await Promise.all([
    id === "new" ? undefined : findAgent(workspace.id, id),
    id === "new" ? [] : versionsFor(workspace.id, id),
    service && getVoicePresets(service),
  ]);
  if (id !== "new" && !agent) notFound();
  const config = agent && savedConfig(agent);
  const meera = id === "new" && (await searchParams).template === "meera";
  const initial = meera ? {
    name: "Meera",
    systemPrompt: (await readFile(join(process.cwd(), "public", "prompts", "meera-paytm-investments.md"), "utf8")).trimEnd()
      + "\n\nRehearsal product interest: {{product_interest}}. Language: {{language}}. Never read language codes aloud.",
    language: presets?.languages.includes("en-hi") ? "en-hi" : "en-IN",
  } : config?.success ? config.data : agent && { name: agent.name, systemPrompt: agent.systemPrompt ?? "" };

  return (
    <div className="grid gap-4">
      <header className="page-heading">
        <Button asChild size="sm" variant="outline" className="mb-3">
          <Link href="/agents"><ArrowLeft weight="bold" aria-hidden="true" data-icon="inline-start" /> Back to agents</Link>
        </Button>
        <h1 tabIndex={-1} data-page-path={"/agents/" + id}>{agent?.name ?? "New agent"}</h1>
        {id === "new" && !meera && <Button asChild variant="outline" className="mt-3">
          <Link href="/agents/new?template=meera">Start a Meera draft</Link>
        </Button>}
      </header>
      <AgentEditor key={meera ? "meera" : id} id={agent?.id} version={agent?.updatedAt.toISOString()} initial={initial}
        serviceState={!service ? "unconfigured" : presets ? "reachable" : "unavailable"} presets={presets ?? undefined} />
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
