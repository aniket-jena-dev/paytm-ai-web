import Link from "next/link";
import { Suspense } from "react";
import { BuildingsIcon as Building2 } from "@phosphor-icons/react/dist/ssr/Buildings";
import { TrayIcon as Inbox } from "@phosphor-icons/react/dist/ssr/Tray";
import { MegaphoneSimpleIcon as Megaphone } from "@phosphor-icons/react/dist/ssr/MegaphoneSimple";
import { UploadSimpleIcon as Upload } from "@phosphor-icons/react/dist/ssr/UploadSimple";
import { WorkspaceEmpty } from "@/components/workspace-empty";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getLeadPage } from "@/features/leads/data";
import { listQuery } from "@/lib/directory";
import { DirectoryTable } from "@/features/leads/directory";
import { DirectoryFilters } from "@/features/leads/directory-filters";
import { filterQuery, readAudienceFilters, type QueryParams } from "@/features/leads/filters";
import { getAuthorizedWorkspace } from "@/lib/authorization";
import Loading from "../loading";

type Props = { searchParams: Promise<QueryParams> };

async function ImportContacts() {
  const importer = await getAuthorizedWorkspace("contacts:import");
  return importer && (
    <Button asChild className="mobile-tap">
      <Link href="/leads/import"><Upload weight="duotone" aria-hidden="true" data-icon="inline-start" />Import contacts</Link>
    </Button>
  );
}

async function LeadResults({ searchParams }: Props) {
  const params = await searchParams;
  let filters;
  try { filters = readAudienceFilters(params); }
  catch { return <WorkspaceEmpty icon={<Inbox weight="duotone" aria-hidden="true" />} title="Invalid lead filters" description="Clear the filters to return to the directory.">
    <Link className="lead-link" href="/leads">Clear filters</Link></WorkspaceEmpty>; }
  const sort = params.sort === "oldest" || params.sort === "score" ? params.sort : "newest";
  const parsed = Number(params.page);
  const [data, manager] = await Promise.all([
    getLeadPage(Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : 1, filters, sort),
    getAuthorizedWorkspace("campaigns:manage"),
  ]);
  if (!data) return <WorkspaceEmpty icon={<Building2 weight="duotone" aria-hidden="true" />} title="Choose a workspace"
    description="Select a workspace from the top bar to see its leads." />;
  const query = filterQuery(filters);
  // Updating the live query must keep the input (and its focus) mounted.
  const filterKey = new URLSearchParams(query);
  filterKey.delete("q");
  filterKey.set("sort", sort);
  const pageLink = (page: number) => "/leads?" + filterQuery(filters, page) + "&sort=" + sort;
  const { total, ready, imported } = data.counts;
  const count = total.toLocaleString("en-IN");
  const leadLabel = total === 1 ? "lead" : "leads";
  return <Card className="gap-4">
    <CardHeader className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="grid gap-1">
        <CardTitle><h2 className="tabular-nums" aria-live="polite" aria-atomic="true">{count} matching {leadLabel}</h2></CardTitle>
        <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <div className="flex items-baseline gap-1">
            <dt>Ready for dry run</dt>
            <dd className="order-first font-medium text-foreground tabular-nums">{ready.toLocaleString("en-IN")}</dd>
          </div>
          <div className="flex items-baseline gap-1">
            <dt>Imported leads</dt>
            <dd className="order-first font-medium text-foreground tabular-nums">{imported.toLocaleString("en-IN")}</dd>
          </div>
        </dl>
      </div>
      {manager && total > 0 && (
        <Button asChild variant="outline" className="mobile-tap h-auto min-h-9 max-w-full whitespace-normal">
          <Link href={"/campaigns/new?audience=leads" + (query ? "&" + query : "")}>
            <Megaphone weight="duotone" aria-hidden="true" data-icon="inline-start" />Create campaign with {count} {leadLabel}
          </Link>
        </Button>
      )}
    </CardHeader>
    <CardContent className="grid min-w-0 gap-4">
      <DirectoryFilters key={filterKey.toString()} filters={filters} sort={sort}
        stages={data.stages} products={data.products} sources={data.sources} batches={data.batches} campaigns={data.attributed} />
      {data.records.length ? <DirectoryTable query={listQuery("leads", params)} records={data.records} /> : <WorkspaceEmpty icon={<Inbox weight="duotone" aria-hidden="true" />}
        title={query ? "No matching leads" : "No leads yet"} description={query ? "Adjust or clear the filters to see more leads." : "Import a contact list to build your first audience."} />}
      {data.pageCount > 1 && <nav aria-label="Lead pages" className="lead-pagination">
        {data.page > 1 && <Button asChild variant="outline"><Link href={pageLink(data.page - 1)}>Previous</Link></Button>}
        <span>Page {data.page} of {data.pageCount}</span>
        {data.page < data.pageCount && <Button asChild variant="outline"><Link href={pageLink(data.page + 1)}>Next</Link></Button>}
      </nav>}
    </CardContent>
  </Card>;
}

export default function Leads(props: Props) {
  return <><header className="page-heading">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h1 tabIndex={-1} data-page-path="/leads">Leads</h1>
      <Suspense fallback={null}><ImportContacts /></Suspense>
    </div>
    <p>Find contacts, check outbound status and build a campaign audience.</p>
  </header>
    <Suspense fallback={<Loading />}><LeadResults {...props} /></Suspense></>;
}
