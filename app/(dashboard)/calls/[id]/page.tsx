import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { readCallArtifacts } from "@/features/voice/call-records";
import { browserRecordingKey, callTranscript } from "@/features/voice/contract";
import { RecordingPlayer } from "@/features/voice/recording-player";
import { RecordingActions } from "@/features/voice/recording-actions";
import { Transcript } from "@/features/voice/transcript";
import { hasWorkspacePermission } from "@/lib/workspace-permissions";
import { RefreshCall } from "@/features/voice/refresh-call";
import { durationLabel, workspaceTime } from "@/lib/directory";
import { getAuthorizedWorkspace } from "@/lib/authorization";
import Loading from "../../loading";

type Props = { params: Promise<{ id: string }> };

async function CallContent({ params }: Props) {
  const access = await getAuthorizedWorkspace("calls:artifacts");
  const { id } = await params;
  if (!access || !z.uuid().safeParse(id).success) notFound();
  const call = await readCallArtifacts(access.organizationId, id);
  if (!call) notFound();

  const transcript = callTranscript.safeParse(call.transcript).data;
  const recorded = call.recordingObjectKey === browserRecordingKey(call.id);
  const src = "/api/voice/recordings/" + call.id;
  const agent = call.name ?? "Agent";
  const actions = <RecordingActions id={id} turns={transcript} recorded={recorded} agent={agent}
    sharing={call.sharing} canShare={hasWorkspacePermission(access.role, "voice:manage")} />;
  const awaiting = ["connecting", "connected", "ending"].includes(call.status) ||
    (call.justEnded &&
      ((call.captureRequested && !recorded) || ((call.captureRequested || call.transcriptRequested) && !transcript)));
  const unavailable = call.captureRequested ? "No recording is available yet." : "Recording was disabled for this test.";
  return (
    <div className="grid gap-4">
      <header className="page-heading">
        <Button asChild size="sm" variant="outline" className="mb-3"><Link href="/calls">Back to calls</Link></Button>
        <h1 tabIndex={-1} data-page-path={"/calls/" + id} className="[overflow-wrap:anywhere]">{call.name ?? "Browser test call"}</h1>
        <p>Browser test · <span className="capitalize">{call.status}</span>{call.duration !== null && " · " + durationLabel(call.duration)}
          {call.startedAt && " · " + workspaceTime.format(call.startedAt) + " IST"}</p>
        <p className="[overflow-wrap:anywhere]">{[call.provider, call.model].filter(Boolean).join(" · ")}</p>
        {call.outcome && <p>{call.outcome}</p>}
        {awaiting && <RefreshCall />}
      </header>
      <Card>
        <CardHeader><CardTitle><h2>Recording</h2></CardTitle></CardHeader>
        <CardContent>
          {recorded ? <RecordingPlayer src={src} label={agent} seconds={call.duration ?? 0} actions={actions} />
            : <p className="text-muted-foreground">{unavailable}</p>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle><h2>Transcript</h2></CardTitle></CardHeader>
        <CardContent>
          {transcript ? (
            <>{!recorded && actions}<Transcript agent={agent} src={recorded ? src : undefined} turns={transcript} seconds={call.duration ?? 0} /></>
          ) : <p className="text-muted-foreground">No transcript is available for this call.</p>}
        </CardContent>
      </Card>
    </div>
  );
}

export default function CallDetails(props: Props) {
  return <Suspense fallback={<Loading />}><CallContent {...props} /></Suspense>;
}
