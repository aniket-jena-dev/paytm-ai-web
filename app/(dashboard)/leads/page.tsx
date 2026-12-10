import Link from "next/link";
import { Suspense } from "react";
import { Building2, Inbox, Megaphone, Upload } from "lucide-react";
import { WorkspaceEmpty } from "@/components/workspace-empty";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getLeadPage } from "@/features/leads/data";
import { DirectoryTable } from "@/features/leads/directory";
import { DirectoryFilters } from "@/features/leads/directory-filters";
import { filterQuery, readAudienceFilters, type QueryParams } from "@/features/leads/filters";
import { getAuthorizedWorkspace } from "@/lib/authorization";
import Loading from "../loading";

type Props = { searchParams: Promise<QueryParams> };

async function LeadResults({ searchParams }: Props) {
  const params = await searchParams;
  let filters;
  try { filters = readAudienceFilters(params); }
  catch { return <WorkspaceEmpty icon={<Inbox />} title="Invalid lead filters" description="Clear the filters to return to the directory.">
    <Link className="lead-link" href="/leads">Clear filters</Link></WorkspaceEmpty>; }
  const sort = params.sort === "oldest" || params.sort === "score" ? params.sort : "newest";
  const parsed = Number(params.page);
  const [data, importer, manager] = await Promise.all([
    getLeadPage(Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : 1, filters, sort),
    getAuthorizedWorkspace("contacts:import"), getAuthorizedWorkspace("campaigns:manage"),
  ]);
  if (!data) return <WorkspaceEmpty icon={<Building2 />} title="Choose a workspace"
    description="Select a workspace from the top bar to see its leads." />;
  const query = filterQuery(filters);
  const pageLink = (page: number) => "/leads?" + filterQuery(filters, page) + "&sort=" + sort;
  return <div className="grid gap-4">
    <div className="flex flex-wrap justify-end gap-2">
      {manager && data.counts.total > 0 && <Button asChild variant="outline"><Link href={"/campaigns/new?audience=leads" + (query ? "&" + query : "")}>
        <Megaphone data-icon="inline-start" />Create campaign from results</Link></Button>}
      {importer && <Button asChild><Link href="/leads/import"><Upload data-icon="inline-start" />Import contacts</Link></Button>}
    </div>
    <dl className="grid grid-cols-3 gap-2">{[["Matching leads", data.counts.total], ["Ready for dry run", data.counts.ready],
      ["File imports", data.counts.imported]].map(([label, value]) => <Card key={label} size="sm"><CardContent>
        <dt className="text-xs text-muted-foreground">{label}</dt><dd className="text-2xl font-semibold tabular-nums">{value.toLocaleString("en-IN")}</dd>
      </CardContent></Card>)}</dl>
    <Card><CardHeader><CardTitle><h2>Lead directory</h2></CardTitle></CardHeader><CardContent className="grid gap-4">
      <DirectoryFilters key={query + "&sort=" + sort} filters={filters} sort={sort}
        stages={data.stages} products={data.products} sources={data.sources} batches={data.batches} campaigns={data.attributed} />
      {data.records.length ? <DirectoryTable records={data.records} /> : <WorkspaceEmpty icon={<Inbox />}
        title={query ? "No matching leads" : "No leads yet"} description={query ? "Adjust or clear the filters to see more leads." : "Import a contact list to build your first audience."} />}
      {data.pageCount > 1 && <nav aria-label="Lead pages" className="lead-pagination">
        {data.page > 1 && <Button asChild variant="outline"><Link href={pageLink(data.page - 1)}>Previous</Link></Button>}
        <span>Page {data.page} of {data.pageCount}</span>
        {data.page < data.pageCount && <Button asChild variant="outline"><Link href={pageLink(data.page + 1)}>Next</Link></Button>}
      </nav>}
    </CardContent></Card>
  </div>;
}

export default function Leads(props: Props) {
  return <><header className="page-heading"><h1 tabIndex={-1} data-page-path="/leads">Leads</h1>
    <p>Find contacts, check outbound status and build a campaign audience.</p></header>
    <Suspense fallback={<Loading />}><LeadResults {...props} /></Suspense></>;
}
