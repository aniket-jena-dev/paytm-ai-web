import Link from "next/link";
import { Suspense } from "react";
import { BuildingsIcon as Building2 } from "@phosphor-icons/react/dist/ssr/Buildings";
import { MegaphoneSimpleIcon as Megaphone } from "@phosphor-icons/react/dist/ssr/MegaphoneSimple";
import { PlusIcon as Plus } from "@phosphor-icons/react/dist/ssr/Plus";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { WorkspaceEmpty } from "@/components/workspace-empty";
import { listCampaigns } from "@/features/campaigns/data";
import { formatCampaignStatus, formatWindow, formatProduct } from "@/features/campaigns/labels";
import { getAuthorizedWorkspace } from "@/lib/authorization";
import { DirectoryPages, DirectorySearch } from "@/components/directory-tools";
import { directoryQuery, type DirectoryProps, pageSize } from "@/lib/directory";
import Loading from "../loading";


async function CampaignsContent({ searchParams }: DirectoryProps) {
  const [workspace, manager] = await Promise.all([
    getAuthorizedWorkspace("workspace:view"),
    getAuthorizedWorkspace("campaigns:manage"),
  ]);
  if (!workspace) {
    return <WorkspaceEmpty icon={<Building2 weight="duotone" aria-hidden="true" />} title="Choose a workspace"
      description="Select a workspace to view its campaigns." />;
  }

  const { q, page } = directoryQuery(await searchParams);
  const campaigns = await listCampaigns(workspace.organizationId, q, page);
  const createLink = manager && (
    <Button asChild className="mobile-tap"><Link href="/campaigns/new"><Plus weight="bold" aria-hidden="true" data-icon="inline-start" /> New campaign</Link></Button>
  );

  if (!campaigns.length && !q && page === 1) {
    return (
      <WorkspaceEmpty icon={<Megaphone weight="duotone" aria-hidden="true" />} title="No campaigns yet"
        description={manager ? "Create a draft to preview who can receive a voice call." : "Campaigns appear here after a draft is saved."}>
        {createLink}
      </WorkspaceEmpty>
    );
  }

  return (
    <div className="grid gap-3">
      {createLink && <div className="flex justify-end">{createLink}</div>}
      <DirectorySearch path="/campaigns" placeholder="Search campaigns" values={{ q }} filters={[]} />
      {!campaigns.length && <p>No matching campaigns. <Link href="/campaigns">Clear search</Link></p>}
      <Card>
        <CardContent>
          <Table aria-label="Workspace campaigns">
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Campaign</TableHead>
                <TableHead scope="col">Status</TableHead>
                <TableHead scope="col" className="hidden sm:table-cell">Product</TableHead>
                <TableHead scope="col" className="hidden md:table-cell">Time window</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {campaigns.slice(0, pageSize).map((campaign) => (
                <TableRow key={campaign.id}>
                  <TableHead scope="row" className="whitespace-normal">
                    <Link className="lead-link [overflow-wrap:anywhere]" href={"/campaigns/" + campaign.id}>
                      {campaign.name}
                    </Link>
                    <span className="block text-xs font-normal text-muted-foreground sm:hidden">{formatProduct(campaign.product)}</span>
                  </TableHead>
                  <TableCell><Badge variant="secondary">{formatCampaignStatus(campaign.status)}</Badge></TableCell>
                  <TableCell className="hidden whitespace-normal sm:table-cell">{formatProduct(campaign.product)}</TableCell>
                  <TableCell className="hidden md:table-cell">
                    {formatWindow(campaign.startsAt, campaign.endsAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <DirectoryPages path="/campaigns" values={{ q }} page={page} more={campaigns.length > pageSize} label="Campaign pages" />
    </div>
  );
}

export default function Campaigns(props: DirectoryProps) {
  return (
    <>
      <header className="page-heading">
        <h1 tabIndex={-1} data-page-path="/campaigns">Campaigns</h1>
        <p>Prepare drafts and review eligibility for voice outreach.</p>
      </header>
      <Suspense fallback={<Loading />}><CampaignsContent {...props} /></Suspense>
    </>
  );
}
