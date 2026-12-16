import Link from "next/link";
import { Suspense } from "react";
import { ArrowUpRightIcon as ArrowUpRight } from "@phosphor-icons/react/dist/ssr/ArrowUpRight";
import { BuildingsIcon as Building2 } from "@phosphor-icons/react/dist/ssr/Buildings";
import { TrayIcon as Inbox } from "@phosphor-icons/react/dist/ssr/Tray";
import { InfoIcon as Info } from "@phosphor-icons/react/dist/ssr/Info";
import { getOverview } from "@/features/overview/data";
import { OverviewFrame } from "@/features/overview/period-switch";
import { MetricValue } from "@/features/overview/metric-value";
import { LeadTable } from "@/features/leads/lead-table";
import { WorkspaceEmpty } from "@/components/workspace-empty";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
      <Card size="sm" aria-labelledby="pipeline-heading">
        <CardHeader>
          <CardTitle><h2 id="pipeline-heading">Onboarding pipeline · Includes samples</h2></CardTitle>
          <CardDescription>
            Leads received in the last {days} days. Each step counts leads at or beyond that stage.
          </CardDescription>
        </CardHeader>
        <CardContent className="pipeline-frame">
          <ol className="pipeline">
            {milestones.map(({ title, total }, index) => (
              <li key={title}>
                <span className="pipeline-step" aria-hidden="true">{index + 1}</span>
                <span>{title}</span>
                <strong><MetricValue value={total} /></strong>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      <div className="overview-metrics">
        <section aria-label={`Results for the last ${days} days`}>
          <dl className="metric-strip">
            <div><dt>Completed calls</dt><dd><MetricValue value={data.callCount} /></dd>
              <dd className="metric-detail">Excludes tests and simulations</dd>
            </div>
            <div>
              <dt>Verified conversion rate</dt><dd>{verifiedRate}</dd>
              <dd className="metric-detail">
                {data.realTotal ? `${countFormat.format(data.verified)} of ${countFormat.format(data.realTotal)} non-sample leads`
                  : "No non-sample leads"}
              </dd>
            </div>
          </dl>
        </section>
        <section aria-label="Live workspace snapshot">
          <dl className="metric-strip snapshot">
            <div><dt>Active campaigns now</dt><dd><MetricValue value={data.campaignCount} /></dd>
              <dd className="metric-detail">
                <Link className="lead-link" href="/campaigns">Dry runs · {countFormat.format(data.running)} running · {countFormat.format(data.paused)} paused</Link>
              </dd>
            </div>
          </dl>
        </section>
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
      <Alert>
        <Info weight="duotone" aria-hidden="true" />
        <AlertDescription>
          Verified conversion uses verified events within the range for leads received within that range.
          Sample and archived leads are excluded from the rate.
          {data.simulated > 0 && ` ${data.simulated} ${data.simulated === 1 ? "lead has" : "leads have"} a simulated conversion.`}
        </AlertDescription>
      </Alert>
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
