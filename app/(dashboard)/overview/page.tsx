import Link from "next/link";
import { Suspense } from "react";
import { ArrowUpRightIcon as ArrowUpRight } from "@phosphor-icons/react/dist/ssr/ArrowUpRight";
import { BuildingsIcon as Building2 } from "@phosphor-icons/react/dist/ssr/Buildings";
import { TrayIcon as Inbox } from "@phosphor-icons/react/dist/ssr/Tray";
import { ChartLineUpIcon } from "@phosphor-icons/react/dist/ssr/ChartLineUp";
import { PhoneCallIcon } from "@phosphor-icons/react/dist/ssr/PhoneCall";
import { MegaphoneIcon } from "@phosphor-icons/react/dist/ssr/Megaphone";
import { UsersThreeIcon } from "@phosphor-icons/react/dist/ssr/UsersThree";
import { IntakeChart } from "@/features/overview/intake-chart";
import { getOverview } from "@/features/overview/data";
import { OverviewFrame } from "@/features/overview/period-switch";
import { MetricValue } from "@/features/overview/metric-value";
import { LeadTable } from "@/features/leads/lead-table";
import { WorkspaceEmpty } from "@/components/workspace-empty";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";

const stages = [
  ["Contacted", "contacted"],
  ["Qualified", "qualified"],
  ["Onboarding started", "onboarding_started"],
  ["Onboarding completed", "onboarding_completed"],
] as const;
const progression = ["new", "contacted", "engaged", "qualified", "onboarding_started", "onboarding_completed"];
const countFormat = new Intl.NumberFormat("en-IN");
const percentFormat = new Intl.NumberFormat("en-IN", { style: "percent", maximumFractionDigits: 1 });
type OverviewProps = { searchParams: Promise<{ period?: string | string[] }> };

function OverviewSkeleton() {
  return (
    <div role="status" aria-label="Loading overview" className="overview-skeleton">
      <Skeleton className="h-44" /><Skeleton className="h-20" /><Skeleton className="h-56" />
    </div>
  );
}

async function OverviewContent({ days }: { days: 7 | 30 }) {
  const data = await getOverview(days);
  if (!data) return (
    <WorkspaceEmpty icon={<Building2 weight="duotone" aria-hidden="true" />} title="Set up your workspace"
      description="Use the workspace menu in the top bar to create or select a workspace." />
  );

  const milestones = [
    { title: "Received", total: data.total },
    ...stages.map(([title, key]) => ({
      title,
      total: data.stages.filter(({ status }) => progression.indexOf(status) >= progression.indexOf(key))
        .reduce((sum, stage) => sum + stage.total, 0),
    })),
  ];
  const verifiedRate = data.realTotal ? percentFormat.format(data.verified / data.realTotal) : "—";

  return (
    <div className="overview-content">
      <dl className="metric-strip" aria-label="Workspace results">
        <div><dt><UsersThreeIcon weight="duotone" aria-hidden />Leads received</dt>
          <dd><MetricValue value={data.total} /></dd>
          <dd className="metric-detail">{countFormat.format(data.total - data.realTotal)} sample leads included</dd>
        </div>
        <div><dt><PhoneCallIcon weight="duotone" aria-hidden />Completed calls</dt><dd><MetricValue value={data.callCount} /></dd>
          <dd className="metric-detail">Excludes tests and simulations</dd>
        </div>
        <div>
          <dt><ChartLineUpIcon weight="duotone" aria-hidden />Verified conversion rate</dt><dd>{verifiedRate}</dd>
          <dd className="metric-detail">
            {data.realTotal ? `${countFormat.format(data.verified)} of ${countFormat.format(data.realTotal)} non-sample leads`
              : "No non-sample leads"}
          </dd>
        </div>
        <div><dt><MegaphoneIcon weight="duotone" aria-hidden />Active campaigns now</dt><dd><MetricValue value={data.campaignCount} /></dd>
          <dd className="metric-detail">
            <Link className="lead-link" href="/campaigns">Dry runs · {countFormat.format(data.running)} running · {countFormat.format(data.paused)} paused</Link>
          </dd>
        </div>
      </dl>
      <div className="overview-breakdown">
        <Card aria-labelledby="intake-heading">
          <CardHeader>
            <CardTitle><h2 id="intake-heading">Lead acquisition</h2></CardTitle>
            <CardDescription>Daily intake for the last {days} days, including samples</CardDescription>
          </CardHeader>
          <CardContent>
            <IntakeChart key={days} series={data.series} />
          </CardContent>
        </Card>
        <Card aria-labelledby="pipeline-heading">
          <CardHeader>
            <CardTitle><h2 id="pipeline-heading">Onboarding pipeline</h2></CardTitle>
            <CardDescription>Leads at or beyond each stage, including samples</CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="pipeline">
              {milestones.map(({ title, total }) => (
                <li key={title}>
                  <span>{title}</span><strong>{countFormat.format(total)}</strong>
                  <Progress aria-label={title} value={total} max={data.total || 1} className="col-span-2 h-1.5" />
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </div>

      <Card size="sm" aria-labelledby="recent-heading">
        <CardHeader>
          <CardTitle><h2 id="recent-heading">Recent leads</h2></CardTitle>
          <CardAction>
            <Button asChild variant="outline" size="sm" className="mobile-tap">
              <Link href="/leads">View leads <ArrowUpRight weight="bold" aria-hidden="true" data-icon="inline-end" /></Link>
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          {data.recent.length > 0 ? <LeadTable records={data.recent} labelledBy="recent-heading" /> : (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon"><Inbox weight="duotone" aria-hidden="true" /></EmptyMedia>
                <EmptyTitle>No recent leads</EmptyTitle>
                <EmptyDescription>No leads were received in the last {days} days.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">
          Conversion counts verified events for leads received in this period. Sample and archived leads are excluded.
          {data.simulated > 0 && ` ${data.simulated} ${data.simulated === 1 ? "lead has" : "leads have"} a simulated conversion.`}
      </p>
    </div>
  );
}

async function OverviewPeriod({ searchParams }: OverviewProps) {
  const { period } = await searchParams;
  const days = period === "7" ? 7 : 30;
  return (
    <OverviewFrame days={days}>
      <Suspense fallback={<OverviewSkeleton />}><OverviewContent days={days} /></Suspense>
    </OverviewFrame>
  );
}

export default function Overview(props: OverviewProps) {
  return <Suspense fallback={<OverviewSkeleton />}><OverviewPeriod {...props} /></Suspense>;
}
