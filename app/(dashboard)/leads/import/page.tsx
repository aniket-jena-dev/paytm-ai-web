import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeftIcon as ArrowLeft } from "@phosphor-icons/react/dist/ssr/ArrowLeft";
import { FileArrowUpIcon as FileUp } from "@phosphor-icons/react/dist/ssr/FileArrowUp";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { WorkspaceEmpty } from "@/components/workspace-empty";
import { ContactImportForm } from "@/features/contact-import/import-form";
import { importCountries } from "@/features/contact-import/review";
import { recentContactImports } from "@/features/contact-import/server";
import { getAuthorizedWorkspace } from "@/lib/authorization";
import Loading from "../../loading";

const importDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

async function ImportContent() {
  const workspace = await getAuthorizedWorkspace("contacts:import");
  if (!workspace) return <WorkspaceEmpty icon={<FileUp weight="duotone" aria-hidden="true" />} title="Contact import is restricted"
    description="Select a workspace where you have permission to import contacts." />;
  const batches = await recentContactImports(workspace.organizationId);
  return (
    <div className="grid gap-4">
      <ContactImportForm key={workspace.organizationId} countries={importCountries()} />
      {batches.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle><h2>Recent imports</h2></CardTitle>
            <CardDescription>The last five completed imports in this workspace.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Source</TableHead>
                  <TableHead scope="col">Imported</TableHead>
                  <TableHead scope="col">Duplicates</TableHead>
                  <TableHead scope="col">Held for review</TableHead>
                  <TableHead scope="col">Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>{batches.map((batch) => (
                <TableRow key={batch.id}>
                  <TableCell className="max-w-64 whitespace-normal break-words">
                    <Link className="lead-link" href={"/leads?batch=" + batch.id}>{batch.filename}</Link><p className="text-xs text-muted-foreground">{batch.sheet}</p>
                  </TableCell>
                  <TableCell>{batch.imported}</TableCell><TableCell>{batch.duplicates}</TableCell><TableCell>{batch.review}</TableCell>
                  <TableCell><time dateTime={batch.createdAt.toISOString()}>{importDate.format(batch.createdAt)}</time></TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function ContactImportPage() {
  return (
    <>
      <header className="page-heading">
        <Button asChild size="sm" variant="outline" className="mb-3">
          <Link href="/leads"><ArrowLeft weight="bold" aria-hidden="true" data-icon="inline-start" /> Back to leads</Link>
        </Button>
        <h1 tabIndex={-1} data-page-path="/leads/import">Import contacts</h1>
        <p>Review and normalize a contact list before adding it to your workspace.</p>
      </header>
      <Suspense fallback={<Loading />}><ImportContent /></Suspense>
    </>
  );
}
