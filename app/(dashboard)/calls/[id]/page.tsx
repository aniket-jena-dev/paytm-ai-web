import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { callMetadata, readCallArtifacts } from "@/features/voice/call-records";
import { browserRecordingKey, callTranscript } from "@/features/voice/contract";
import { RecordingPlayer } from "@/features/voice/recording-player";
import { RecordingActions } from "@/features/voice/recording-actions";
import { Transcript } from "@/features/voice/transcript";
import { canAccess } from "@/lib/workspace-policy";
import { RefreshCall } from "@/features/voice/refresh-call";
import { listQuery, type DirectoryProps, durationLabel, workspaceTime } from "@/lib/directory";
import { getAuthorizedWorkspace } from "@/lib/authorization";
import Loading from "../../loading";

type Props = DirectoryProps & { params: Promise<{ id: string }> };

async function CallContent({ params, searchParams }: Props) {
  const access = await getAuthorizedWorkspace("workspace:view");
  const { id } = await params;
  if (!access || !z.uuid().safeParse(id).success) notFound();
  const back = "/calls" + listQuery("calls", await searchParams) + "#" + id;
  const artifacts = canAccess(access.role, "calls:artifacts", access.policy);
  const call = artifacts ? await readCallArtifacts(access.organizationId, id) : null;
  if (!call) {
    const row = await callMetadata(access.organizationId, id);
    if (!row) notFound();
    const label = row.kind === "phone_test" ? "Phone simulation" : row.kind === "ivr_test" ? "IVR test"
      : row.kind === "browser_test" ? "Browser test" : row.simulated ? "Sample call" : "Call";
    return <div className="grid gap-4">
      <header className="page-heading">
        <Link className="lead-link" href={back}>Back to calls</Link>
        <h1 tabIndex={-1} data-page-path={"/calls/" + id}>{row.name ?? label}</h1>
        <p>{label} · {row.direction} · {row.status} {row.duration !== null && " · " + durationLabel(row.duration)}</p>
        {row.startedAt && <p>{workspaceTime.format(row.startedAt)} IST</p>}
      </header>
      <Card><CardContent className="grid gap-2">
        {row.leadId && <Link className="lead-link" href={"/leads/" + row.leadId}>{row.lead}</Link>}
        {row.campaignId && <Link className="lead-link" href={"/campaigns/" + row.campaignId}>{row.campaign}</Link>}
        <p>{row.status === "unknown" ? "Dispatch unconfirmed. Check the provider before taking further action." : row.outcome}</p>
        <p className="text-muted-foreground">{artifacts ? "Recording and transcript unavailable." : "Your role can view call details only."}</p>
      </CardContent></Card>
    </div>;
  }

  const transcript = callTranscript.safeParse(call.transcript).data;
  const cues = transcript && z.array(z.object({
    index: z.number().int().min(0).max(transcript.length - 1),
    start: z.number().min(0).max(600), end: z.number().min(0).max(600),
  }).refine(c => c.end > c.start)).min(1).max(5000).safeParse(call.legacyCues).data;
  const recorded = call.recordingObjectKey === browserRecordingKey(call.id);
  const src = "/api/voice/recordings/" + call.id;
  const agent = call.name ?? "Agent";
  const actions = <RecordingActions id={id} turns={transcript} recorded={recorded} agent={agent}
    sharing={call.sharing} canShare={canAccess(access.role, "calls:share", access.policy)} />;
  const awaiting = ["connecting", "connected", "ending"].includes(call.status) ||
    (call.justEnded &&
      ((call.captureRequested && !recorded && !call.recordingFailed) || ((call.captureRequested || call.transcriptRequested) && !transcript)));
  const unavailable = call.recordingFailed ? "Recording could not be stored." : call.captureRequested ? "No recording is available yet." : "Recording was disabled for this test.";
  return (
    <div className="grid gap-4">
      <header className="page-heading">
        <Button asChild size="sm" variant="outline" className="mb-3"><Link href={back}>Back to calls</Link></Button>
        <h1 tabIndex={-1} data-page-path={"/calls/" + id} className="[overflow-wrap:anywhere]">{call.name ?? "Browser test call"}</h1>
        <p>Browser test · <span className="capitalize">{call.status}</span>{call.duration !== null && " · " + durationLabel(call.duration)}
          {call.startedAt && " · " + workspaceTime.format(call.startedAt) + " IST"}</p>
        <p className="[overflow-wrap:anywhere]">{[call.provider, call.model].filter(Boolean).join(" · ")}</p>
        {call.outcome && <p>{call.outcome}</p>}
        {awaiting && <RefreshCall key={call.id} />}
      </header>
      <Card>
        <CardHeader><CardTitle><h2>Recording</h2></CardTitle></CardHeader>
        <CardContent>
          {recorded ? <RecordingPlayer turns={cues ? undefined : transcript} src={src} label={agent} seconds={call.duration ?? 0} actions={actions} />
            : <p className="text-muted-foreground">{unavailable}</p>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle><h2>Transcript</h2></CardTitle></CardHeader>
        <CardContent>
          {transcript ? (
            <>{!recorded && actions}<Transcript estimates={cues} agent={agent} src={recorded ? src : undefined} turns={transcript} seconds={call.duration ?? 0} /></>
          ) : <p className="text-muted-foreground">No transcript is available for this call.</p>}
        </CardContent>
      </Card>
    </div>
  );
}

export default function CallDetails(props: Props) {
  return <Suspense fallback={<Loading />}><CallContent {...props} /></Suspense>;
}
