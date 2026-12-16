import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeftIcon as ArrowLeft } from "@phosphor-icons/react/dist/ssr/ArrowLeft";
import { RobotIcon as Bot } from "@phosphor-icons/react/dist/ssr/Robot";
import { UsersThreeIcon as Users } from "@phosphor-icons/react/dist/ssr/UsersThree";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { WorkspaceEmpty } from "@/components/workspace-empty";
import { CampaignForm } from "@/features/campaigns/campaign-form";
import { getAudiencePreview, getCampaign, listPublishedAgents } from "@/features/campaigns/data";
import { describeAudience, formatWindow, formatCampaignStatus, formatProduct } from "@/features/campaigns/labels";
import { getAuthorizedWorkspace } from "@/lib/authorization";
import { dryRunProgress, listDryRunResults } from "@/features/campaigns/controls";
import { RunPanel } from "@/features/campaigns/run-panel";
import { PhoneSimulation } from "@/features/campaigns/phone-simulation";
import { twilioConfig } from "@/features/campaigns/twilio";
import { IvrTest } from "@/features/campaigns/ivr-test";
import { hasWorkspacePermission } from "@/lib/workspace-permissions";
import { readAudienceFilters, voiceLabels, type QueryParams, type AudienceFilters } from "@/features/leads/filters";
import Loading from "../../loading";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<QueryParams> };
type Campaign = NonNullable<Awaited<ReturnType<typeof getCampaign>>>;

const eligibilityLabels = voiceLabels;

const numberFormat = new Intl.NumberFormat("en-IN");

async function CampaignDetails({ params, searchParams }: Props) {
  const { id } = await params;
  if (id === "new") {
    const query = await searchParams;
    let filters: AudienceFilters | undefined;
    try { if (query.audience === "leads") filters = readAudienceFilters(query); }
    catch { notFound(); }
    return <NewCampaign filters={filters} />;
  }
  if (!z.uuid().safeParse(id).success) notFound();

  const workspace = await getAuthorizedWorkspace("workspace:view");
  if (!workspace) notFound();

  const campaign = await getCampaign(workspace.organizationId, id);
  if (!campaign) notFound();
  const [manager, progress] = await Promise.all([getAuthorizedWorkspace("campaigns:manage"), dryRunProgress(workspace.organizationId, id)]);
  const test = twilioConfig();
  const page = Number((await searchParams).page);

  return (
    <>
      <header className="page-heading">
        <h1 tabIndex={-1} data-page-path={"/campaigns/" + campaign.id} className="[overflow-wrap:anywhere]">{campaign.name}</h1>
        {campaign.description && <p className="max-w-prose whitespace-pre-wrap [overflow-wrap:anywhere]">{campaign.description}</p>}
      </header>
      <div className="grid gap-4">
        <Card>
          <CardHeader><CardTitle><h2>Campaign configuration</h2></CardTitle></CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4 lg:grid-cols-4">
              <div>
                <dt className="text-muted-foreground">Status</dt>
                <dd className="mt-1"><Badge variant="secondary">{formatCampaignStatus(campaign.status)}</Badge></dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Product</dt>
                <dd className="mt-1 [overflow-wrap:anywhere]">{formatProduct(campaign.product)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Contact source</dt>
                <dd className="mt-1">{campaign.restrictToImports ? "Imported contacts" : "All workspace contacts"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Voice agent</dt>
                <dd className="mt-1 [overflow-wrap:anywhere]">
                  {campaign.agentName && campaign.revisionVersion
                    ? <>{campaign.agentName}<span className="block text-muted-foreground">Revision {campaign.revisionVersion}</span></>
                    : "Unassigned"}
                </dd>
              </div>
              <div className="col-span-2"><dt className="text-muted-foreground">Time window</dt><dd>{formatWindow(campaign.startsAt, campaign.endsAt)}</dd></div>
              {campaign.audienceFilters && <div className="col-span-2"><dt className="text-muted-foreground">Lead filters</dt><dd>{describeAudience(campaign.audienceFilters)}</dd></div>}
            </dl>
          </CardContent>
        </Card>
        <RunPanel id={campaign.id} version={campaign.controlVersion} status={campaign.status} startsAt={campaign.startsAt?.toISOString() ?? null}
          endsAt={campaign.endsAt?.toISOString() ?? null} manager={!!manager} progress={progress} hasRevision={!!campaign.agentRevisionId} />
        {test && test.TWILIO_TEST_OPERATOR_ID === manager?.user.id && test.TWILIO_TEST_CAMPAIGN_ID === id &&
          hasWorkspacePermission(manager.role, "voice:manage") && campaign.status === "preview_completed" &&
          (!campaign.startsAt || campaign.startsAt <= new Date()) && (!campaign.endsAt || campaign.endsAt > new Date()) &&
          <IvrTest campaignId={id} suffix={test.TWILIO_TEST_TO.slice(-4)} />}
        <Suspense fallback={<Loading />}>
          {campaign.status.startsWith("preview_") ? <SavedAudience page={Number.isInteger(page) && page > 0 && page <= 1000000 ? page : 1} organizationId={workspace.organizationId} campaign={campaign}
            canSimulate={hasWorkspacePermission(manager?.role, "voice:manage")} /> : <AudiencePreview organizationId={workspace.organizationId} campaign={campaign} />}
        </Suspense>
      </div>
    </>
  );
}

async function NewCampaign({ filters }: { filters?: AudienceFilters }) {
  const workspace = await getAuthorizedWorkspace("campaigns:manage");
  if (!workspace) notFound();

  const [agents, voiceManager] = await Promise.all([
    listPublishedAgents(workspace.organizationId),
    getAuthorizedWorkspace("voice:manage"),
  ]);

  return (
    <>
      <header className="page-heading">
        <h1 tabIndex={-1} data-page-path="/campaigns/new">New campaign</h1>
        <p>Choose a published agent and save a draft to preview its audience.</p>
      </header>
      {agents.length ? <CampaignForm agents={agents} filters={filters} /> : (
        <WorkspaceEmpty icon={<Bot weight="duotone" aria-hidden="true" />} title="Publish a voice agent first"
          description={voiceManager
            ? "Publish a revision in AI Agents. That revision can then be assigned to a campaign."
            : "Ask a workspace owner or admin to publish an agent revision for this campaign."}>
          {voiceManager
            ? <Button asChild className="mobile-tap"><Link href="/agents">Open AI Agents</Link></Button>
            : <Button asChild variant="outline" className="mobile-tap">
                <Link href="/campaigns"><ArrowLeft weight="bold" aria-hidden="true" data-icon="inline-start" /> Back to campaigns</Link>
              </Button>}
        </WorkspaceEmpty>
      )}
    </>
  );
}

async function SavedAudience({ organizationId, campaign, canSimulate, page }: { page: number; organizationId: string; campaign: Campaign; canSimulate: boolean }) {

  const now = new Date();
  const open = campaign.status !== "preview_paused" && (!campaign.startsAt || campaign.startsAt <= now)
    && (!campaign.endsAt || campaign.endsAt > now);
  const [rows, available] = await Promise.all([
    listDryRunResults(organizationId, campaign.id, page),
    canSimulate && open ? listDryRunResults(organizationId, campaign.id, 1, true) : [],
  ]);
  return <Card><CardHeader><CardTitle><h2>Saved audience</h2></CardTitle>
    <CardDescription>Page {page} · Eligible contacts first. Each result reflects eligibility at the time of its check.</CardDescription></CardHeader>
    <CardContent>
      {canSimulate && open && <PhoneSimulation id={campaign.id} version={campaign.controlVersion}
        contacts={available
          .map(row => [row.id, row.name + " · " + row.id.slice(0, 6)])} />}
      <Table aria-label="Saved audience"><TableHeader><TableRow><TableHead>Lead</TableHead><TableHead>Dry run result</TableHead></TableRow></TableHeader>
      <TableBody>{rows.slice(0, 50).map((row) => <TableRow key={row.id}><TableHead scope="row">
        {row.archived ? row.name : <Link className="lead-link" href={"/leads/" + row.id}>{row.name}</Link>}</TableHead>
        <TableCell>{row.result ? voiceLabels[row.result as keyof typeof voiceLabels] ?? "Archived" : "Awaiting check"}
          {row.simulation && <div className="text-xs text-muted-foreground">{row.simulation}</div>}</TableCell>
      </TableRow>)}</TableBody></Table>
      <nav className="flex gap-4" aria-label="Audience pages">
        {page > 1 && <Link className="lead-link" href={"?page=" + (page-1)}>Previous</Link>}
        {rows.length > 50 && <Link className="lead-link" href={"?page=" + (page+1)}>Next</Link>}
      </nav>
    </CardContent></Card>;
}

async function AudiencePreview({ organizationId, campaign }: { organizationId: string; campaign: Campaign }) {
  const { total, eligible, rows } = await getAudiencePreview(organizationId, campaign);
  return (
    <Card>
      <CardHeader>
        <CardTitle><h2 id={"campaign-audience-" + campaign.id}>Audience preview</h2></CardTitle>
        <CardDescription>The dry run checks for a valid phone number and workspace opt-outs. Live dialing uses separate telecom checks.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <dl className="grid grid-cols-3 gap-x-2 gap-y-3 border-b pb-4 text-sm sm:gap-x-6">
          <div>
            <dt className="text-muted-foreground">Matched</dt>
            <dd className="mt-1 font-semibold tabular-nums">{numberFormat.format(total)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Ready for dry run</dt>
            <dd className="mt-1 font-semibold tabular-nums">{numberFormat.format(eligible)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Excluded</dt>
            <dd className="mt-1 font-semibold tabular-nums">{numberFormat.format(total - eligible)}</dd>
          </div>
        </dl>
        {!rows.length ? (
          <WorkspaceEmpty icon={<Users weight="duotone" aria-hidden="true" />} title="No matching leads"
            description="When a lead matches the campaign’s product and contact source, it appears here." />
        ) : (
          <Table aria-labelledby={"campaign-audience-" + campaign.id}>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Lead</TableHead>
                <TableHead scope="col">Dry run status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((lead) => (
                <TableRow key={lead.id}>
                  <TableHead scope="row" className="whitespace-normal [overflow-wrap:anywhere]">
                    <Link className="lead-link" href={"/leads/" + lead.id}>
                      {[lead.firstName, lead.lastName].filter(Boolean).join(" ")}
                    </Link>
                  </TableHead>
                  <TableCell className="whitespace-normal">
                    <Badge variant={lead.eligibility === "eligible" ? "secondary" : "outline"}>
                      {eligibilityLabels[lead.eligibility]}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {rows.length < total && rows.length > 0 && (
          <p className="text-muted-foreground">Showing {numberFormat.format(rows.length)} of {numberFormat.format(total)} matched leads.</p>
        )}
      </CardContent>
    </Card>
  );
}

export default function Campaign(props: Props) {
  return <Suspense fallback={<Loading />}><CampaignDetails {...props} /></Suspense>;
}
