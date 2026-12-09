import Link from "next/link";
import { Suspense } from "react";
import { Building2, Inbox, Upload } from "lucide-react";
import { WorkspaceEmpty } from "@/components/workspace-empty";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getLeadPage } from "@/features/leads/data";
import { LeadTable } from "@/features/leads/lead-table";
import { getAuthorizedWorkspace } from "@/lib/authorization";
import Loading from "../loading";

type Props = { searchParams: Promise<{ page?: string }> };

async function LeadResults({ searchParams }: Props) {
  const { page } = await searchParams;
  const parsed = Number(page);
  const [data, importer] = await Promise.all([
    getLeadPage(Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : 1),
    getAuthorizedWorkspace("contacts:import"),
  ]);
  const importLink = importer && (
    <Button asChild><Link href="/leads/import"><Upload data-icon="inline-start" /> Import contacts</Link></Button>
  );
  if (!data) return <WorkspaceEmpty icon={<Building2 />} title="Choose a workspace"
    description="Select a workspace from the top bar to see its leads." />;
  if (!data.records.length) return <WorkspaceEmpty icon={<Inbox />} title="No leads yet"
    description="Import contacts or add leads through an acquisition source.">{importLink}</WorkspaceEmpty>;

  return (
    <Card>
      <CardHeader>
        <CardTitle><h2 id="lead-list">Workspace leads</h2></CardTitle>
        {importLink}
      </CardHeader>
      <CardContent>
        <LeadTable records={data.records} labelledBy="lead-list" />
        <nav aria-label="Lead pages" className="lead-pagination">
          {data.page > 1 && <Button asChild variant="outline"><Link href={"/leads?page=" + (data.page - 1)}>Previous</Link></Button>}
          <span>Page {data.page} of {data.pageCount}</span>
          {data.page < data.pageCount && <Button asChild variant="outline"><Link href={"/leads?page=" + (data.page + 1)}>Next</Link></Button>}
        </nav>
      </CardContent>
    </Card>
  );
}

export default function Leads(props: Props) {
  return (
    <>
      <header className="page-heading"><h1 tabIndex={-1} data-page-path="/leads">Leads</h1><p>Review acquisition and onboarding records for this workspace.</p></header>
      <Suspense fallback={<Loading />}><LeadResults {...props} /></Suspense>
    </>
  );
}
