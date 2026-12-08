import Link from "next/link";
import { Suspense } from "react";
import { ArrowUpRight, Building2 } from "lucide-react";
import { getOverview } from "@/features/overview/data";
import { PeriodSwitch } from "@/features/overview/period-switch";
import Loading from "../loading";

const milestones = [
  ["Received", ["new", "contacted", "engaged", "qualified", "onboarding_started", "onboarding_completed"]],
  ["Contacted", ["contacted", "engaged", "qualified", "onboarding_started", "onboarding_completed"]],
  ["Qualified", ["qualified", "onboarding_started", "onboarding_completed"]],
  ["Onboarding started", ["onboarding_started", "onboarding_completed"]],
  ["Onboarding completed", ["onboarding_completed"]],
] as const;

const formatDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const formatNumber = new Intl.NumberFormat("en-IN");
const label = (value: string) => value.replaceAll("_", " ");

type OverviewProps = { searchParams: Promise<{ period?: string | string[] }> };

async function OverviewContent({ searchParams }: OverviewProps) {
  const { period } = await searchParams;
  const days = period === "7" ? 7 : 30;
  const data = await getOverview(days);

  if (!data) return (
    <section className="empty-panel">
      <span className="empty-icon"><Building2 size={24} /></span>
      <h2>Set up your workspace</h2>
      <p>Use the workspace menu in the top bar to create an organization or select one you belong to.</p>
    </section>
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
      <section className="data-panel" aria-labelledby="pipeline-heading">
        <header className="data-panel-header">
          <div><h2 id="pipeline-heading">Onboarding pipeline</h2>
            <p>Leads received in the last {days} days, by current stage.</p></div>
        </header>
        <ol className="pipeline">
          {milestones.map(([title, statuses], index) => (
            <li key={title}>
              <span className="pipeline-step">{index + 1}</span>
              <span>{title}</span>
              <strong>{formatNumber.format(index === 0 ? data.total : data.stages
                .filter(({ status }) => (statuses as readonly string[]).includes(status))
                .reduce((sum, stage) => sum + stage.total, 0))}</strong>
            </li>
          ))}
        </ol>
      </section>
      <dl className="metric-strip">
        {metrics.map(([name, value]) => (
          <div key={name}><dt>{name}</dt><dd>{typeof value === "number" ? formatNumber.format(value) : value}</dd></div>
        ))}
      </dl>
      <section className="data-panel" aria-labelledby="recent-heading">
        <header className="data-panel-header">
          <div><h2 id="recent-heading">Recent leads</h2><p>Latest acquisitions in the selected period.</p></div>
          <Link className="secondary-button" href="/leads">Leads <ArrowUpRight size={15} /></Link>
        </header>
        {data.recent.length ? <div className="table-scroll">
          <table className="lead-preview">
            <thead><tr><th>Lead</th><th>Product</th><th>Source</th><th>Stage</th><th>Received</th></tr></thead>
            <tbody>{data.recent.map((lead) => (
              <tr key={lead.id}>
                <th scope="row">{[lead.firstName, lead.lastName].filter(Boolean).join(" ")}
                  {lead.simulated && <span className="sample-label">Sample</span>}</th>
                <td>{lead.product ? label(lead.product) : "—"}</td>
                <td>{lead.source ? label(lead.source) : "—"}</td>
                <td><span className="stage-label">{label(lead.status)}</span></td>
                <td>{formatDate.format(lead.createdAt)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div> : <p className="table-empty">No leads were received in the last {days} days.</p>}
      </section>
      {data.simulated > 0 && <p className="simulation-note">{data.simulated} leads have a simulated conversion. These are excluded from the verified conversion rate.</p>}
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
