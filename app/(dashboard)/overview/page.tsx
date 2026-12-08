import Link from "next/link";
import { Suspense } from "react";
import { ArrowUpRight, Building2, Inbox, Info } from "lucide-react";
import { getOverview } from "@/features/overview/data";
import { PeriodSwitch } from "@/features/overview/period-switch";
import { MetricValue } from "@/features/overview/metric-value";
import { WorkspaceEmpty } from "@/components/workspace-empty";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import Loading from "../loading";

const milestones = [
  ["Received", ["new", "contacted", "engaged", "qualified", "onboarding_started", "onboarding_completed"]],
  ["Contacted", ["contacted", "engaged", "qualified", "onboarding_started", "onboarding_completed"]],
  ["Qualified", ["qualified", "onboarding_started", "onboarding_completed"]],
  ["Onboarding started", ["onboarding_started", "onboarding_completed"]],
  ["Onboarding completed", ["onboarding_completed"]],
] as const;

const formatDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const label = (value: string) => value.replaceAll("_", " ");

type OverviewProps = { searchParams: Promise<{ period?: string | string[] }> };

async function OverviewContent({ searchParams }: OverviewProps) {
  const { period } = await searchParams;
  const days = period === "7" ? 7 : 30;
  const data = await getOverview(days);

  if (!data) return (
    <WorkspaceEmpty icon={<Building2 />} title="Set up your workspace"
      description="Use the workspace menu in the top bar to create an organization or select one you belong to." />
  );

  const verifiedRate = data.total ? data.verified / data.total : 0;
  const metrics = [
    ["New leads", data.total],
    ["Completed calls", data.callCount],
    ["Active campaigns", data.campaignCount],
    ["Verified conversion rate", data.total ? new Intl.NumberFormat("en-IN", { style: "percent", maximumFractionDigits: 1 }).format(verifiedRate) : "—"],
  ] as const;

  return (
    <>
      <div className="overview-toolbar">
        <p>{data.organizationName}</p>
        <PeriodSwitch days={days} />
      </div>
      <Card aria-labelledby="pipeline-heading">
        <CardHeader>
          <CardTitle><h2 id="pipeline-heading">Onboarding pipeline</h2></CardTitle>
          <CardDescription>Leads received in the last {days} days, by current stage.</CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="pipeline">
            {milestones.map(([title, statuses], index) => {
              const total = index === 0 ? data.total : data.stages
                .filter(({ status }) => (statuses as readonly string[]).includes(status))
                .reduce((sum, stage) => sum + stage.total, 0);
              return (
                <li key={title}>
                  <span className="pipeline-step">{index + 1}</span>
                  <span>{title}</span>
                  <strong><MetricValue value={total} /></strong>
                </li>
              );
            })}
          </ol>
        </CardContent>
      </Card>
      <dl className="metric-strip">
        {metrics.map(([name, value]) => (
          <div key={name}><dt>{name}</dt><dd>{typeof value === "number" ? <MetricValue value={value} /> : value}</dd></div>
        ))}
      </dl>
      <Card aria-labelledby="recent-heading">
        <CardHeader>
          <CardTitle><h2 id="recent-heading">Recent leads</h2></CardTitle>
          <CardDescription>Latest acquisitions in the selected period.</CardDescription>
          <CardAction>
            <Button asChild variant="outline" size="sm">
              <Link href="/leads">Leads <ArrowUpRight data-icon="inline-end" /></Link>
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          {data.recent.length > 0 ? (
            <Table aria-labelledby="recent-heading">
              <TableHeader>
                <TableRow>{["Lead", "Product", "Source", "Stage", "Received"].map((name) => (
                  <TableHead scope="col" key={name}>{name}</TableHead>
                ))}</TableRow>
              </TableHeader>
              <TableBody>
                {data.recent.map((lead) => (
                  <TableRow key={lead.id}>
                    <TableHead scope="row">
                      {[lead.firstName, lead.lastName].filter(Boolean).join(" ")}
                      {lead.simulated && <Badge variant="outline" className="ms-2">Sample</Badge>}
                    </TableHead>
                    <TableCell>{lead.product ? label(lead.product) : "—"}</TableCell>
                    <TableCell>{lead.source ? label(lead.source) : "—"}</TableCell>
                    <TableCell><Badge variant="secondary" className="stage-badge">{label(lead.status)}</Badge></TableCell>
                    <TableCell>{formatDate.format(lead.createdAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon"><Inbox /></EmptyMedia>
                <EmptyTitle>No recent leads</EmptyTitle>
                <EmptyDescription>No leads were received in the last {days} days.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </CardContent>
      </Card>
      {data.simulated > 0 && (
        <Alert className="mt-4">
          <Info />
          <AlertDescription>
            {data.simulated} {data.simulated === 1 ? "lead has" : "leads have"} a simulated conversion.
            Simulated conversions are excluded from the verified conversion rate.
          </AlertDescription>
        </Alert>
      )}
    </>
  );
}

export default function Overview(props: OverviewProps) {
  return (
    <>
      <header className="page-heading"><div><h1>Overview</h1>
        <p>Track lead acquisition and onboarding across your workspace.</p></div></header>
      <Suspense fallback={<Loading />}><OverviewContent {...props} /></Suspense>
    </>
  );
}
