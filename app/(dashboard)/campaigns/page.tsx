import Link from "next/link";
import { Suspense } from "react";
import { Building2, Megaphone, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { WorkspaceEmpty } from "@/components/workspace-empty";
import { listCampaigns } from "@/features/campaigns/data";
import { formatCampaignStatus, formatProduct } from "@/features/campaigns/labels";
import { getAuthorizedWorkspace } from "@/lib/authorization";
import Loading from "../loading";

const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

async function CampaignsContent() {
  const [workspace, manager] = await Promise.all([
    getAuthorizedWorkspace("workspace:view"),
    getAuthorizedWorkspace("campaigns:manage"),
  ]);
  if (!workspace) {
    return <WorkspaceEmpty icon={<Building2 />} title="Choose a workspace"
      description="Select a workspace to view its campaigns." />;
  }

  const campaigns = await listCampaigns(workspace.organizationId);
  const createLink = manager && (
    <Button asChild className="mobile-tap"><Link href="/campaigns/new"><Plus data-icon="inline-start" /> New campaign</Link></Button>
  );

  if (!campaigns.length) {
    return (
      <WorkspaceEmpty icon={<Megaphone />} title="No campaigns yet"
        description={manager ? "Create a draft to preview who can receive a voice call." : "Campaigns appear here after a draft is saved."}>
        {createLink}
      </WorkspaceEmpty>
    );
  }

  return (
    <div className="grid gap-3">
      {createLink && <div className="flex justify-end">{createLink}</div>}
      <Card>
        <CardContent>
          <Table aria-label="Workspace campaigns">
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Campaign</TableHead>
                <TableHead scope="col">Status</TableHead>
                <TableHead scope="col" className="hidden sm:table-cell">Product</TableHead>
                <TableHead scope="col" className="hidden md:table-cell">Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {campaigns.map((campaign) => (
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
                    <time dateTime={campaign.createdAt.toISOString()}>{dateFormat.format(campaign.createdAt)}</time>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

export default function Campaigns() {
  return (
    <>
      <header className="page-heading">
        <h1 tabIndex={-1} data-page-path="/campaigns">Campaigns</h1>
        <p>Prepare drafts and review eligibility for voice outreach.</p>
      </header>
      <Suspense fallback={<Loading />}><CampaignsContent /></Suspense>
    </>
  );
}
