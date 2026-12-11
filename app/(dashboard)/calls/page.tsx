import { Suspense } from "react";
import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { Phone } from "lucide-react";
import { db } from "@/db";
import { calls } from "@/db/schema";
import { getWorkspaceAccess } from "@/lib/authorization";
import { hasWorkspacePermission } from "@/lib/workspace-permissions";
import { simulatedCall } from "@/features/voice/call-records";
import { isTerminal } from "@/features/voice/contract";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { WorkspaceEmpty } from "@/components/workspace-empty";
import Loading from "../loading";

const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

async function CallRecords() {
  const access = await getWorkspaceAccess();
  if (!access?.active) return <WorkspaceEmpty icon={<Phone />} title="Choose a workspace"
    description="Select a workspace to view its call history." />;
  const canReadArtifacts = hasWorkspacePermission(access.active.role, "calls:artifacts");
  const recent = await db.select({
    id: calls.id, kind: calls.kind, status: calls.status, startedAt: calls.startedAt, endedAt: calls.endedAt,
    duration: calls.duration, outcome: calls.outcome, expiresAt: calls.testExpiresAt,
    simulated: simulatedCall,
    agentName: sql<string | null>`${calls.testConfiguration}->>'name'`,
  }).from(calls).where(eq(calls.organizationId, access.active.id))
    .orderBy(sql`coalesce(${calls.startedAt}, ${calls.endedAt}, ${calls.testExpiresAt} - interval '15 minutes') desc nulls last`, desc(calls.id)).limit(100);
  if (!recent.length) return <WorkspaceEmpty icon={<Phone />} title="No calls yet"
    description="Completed and in-progress voice tests appear here." />;

  return (
    <Card>
      <CardHeader><CardTitle><h2>Workspace call history</h2></CardTitle></CardHeader>
      <CardContent>
        <ul className="divide-y">
          {recent.map((call) => {
            const test = call.kind === "browser_test";
            const expired = test && !isTerminal(call.status) && call.expiresAt && call.expiresAt < new Date();
            const date = call.startedAt ?? call.endedAt;
            return (
              <li key={call.id} className="grid gap-1 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={test || call.simulated ? "outline" : "secondary"}>{test ? "Browser test" : call.simulated ? "Sample call" : "Production"}</Badge>
                  {call.agentName && <span className="break-words font-medium">{call.agentName}</span>}
                  <span className="capitalize">{expired ? (call.status === "ending" ? "Result unavailable" : "Expired") : call.status}</span>
                  {call.duration !== null && <span className="tabular-nums text-muted-foreground">{call.duration}s</span>}
                </div>
                {date && <time dateTime={date.toISOString()} className="text-muted-foreground">{dateTime.format(date)}</time>}
                {expired && call.status === "ending" && <p className="text-muted-foreground">The voice service has not confirmed the final result.</p>}
                {call.outcome && <p className="break-words">{call.outcome}</p>}
                {test && canReadArtifacts && <Link className="lead-link w-fit" href={"/calls/" + call.id}>View call details</Link>}
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}

export default function Calls() {
  return (
    <>
      <header className="page-heading">
        <h1 tabIndex={-1} data-page-path="/calls">Calls</h1>
        <p>Review call results and browser tests for this workspace.</p>
      </header>
      <Suspense fallback={<Loading />}><CallRecords /></Suspense>
    </>
  );
}
