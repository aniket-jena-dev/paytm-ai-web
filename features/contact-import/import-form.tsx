"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Disclosure } from "@/components/disclosure";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  contactFields, extraColumns, isSensitiveColumn, importOptions, MAX_FILE_BYTES, suggestMapping, type ColumnMapping,
  type ContactField, type ContactPreview, type ImportReceipt, type ReviewStatus,
} from "./contract";

const PAGE_SIZE = 15;
const states = ["all", "ready", "duplicate", "review"] as const;
const statusLabel = { all: "All rows", ready: "Ready", duplicate: "Duplicate", review: "Needs review" };
type Inspect = { sheets: string[]; headers: string[]; rowCount: number };

async function requestImport<T>(file: File, action: string, fields?: Record<string, string>) {
  const body = new FormData();
  body.set("file", file);
  body.set("action", action);
  for (const [key, value] of Object.entries(fields ?? {})) body.set(key, value);

  const response = await fetch("/api/leads/import", { method: "POST", body });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new Error(typeof data?.error === "string" ? data.error : "The import step failed. Try again.");
  }
  return data as T;
}

function downloadReview(preview: ContactPreview) {
  // Only row numbers and validation guidance. Never export contact values or excluded fields.
  const lines = preview.rows.filter(row => row.status === "review").map(row =>
    "Row " + row.row + " — " + row.reason);
  const url = URL.createObjectURL(new Blob([
    "Correct these rows in the original file, then preview it again. Exact matches will be skipped.\n\n", lines.join("\n"),
  ], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "contact-review.txt";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ReviewTable({ preview }: { preview: ContactPreview }) {
  const [filter, setFilter] = useState<(typeof states)[number]>("all");
  const [page, setPage] = useState(0);
  const filtered = preview.rows.filter(({ status }) => filter === "all" || filter === status);
  const pageCount = Math.ceil(filtered.length / PAGE_SIZE);
  const visible = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  function badge(status: ReviewStatus) {
    return <Badge variant={status === "review" ? "destructive" : status === "ready" ? "default" : "secondary"}>
      {statusLabel[status]}
    </Badge>;
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2" aria-label="Filter preview rows" role="group">
        {states.map((value) => (
          <Button key={value} type="button" size="sm" variant={filter === value ? "secondary" : "outline"}
            aria-pressed={filter === value} onClick={() => { setFilter(value); setPage(0); }}>
            {statusLabel[value]} ({value === "all" ? preview.rows.length : preview.summary[value]})
          </Button>
        ))}
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Row</TableHead>
            <TableHead scope="col">Name</TableHead>
            <TableHead scope="col">Phone or email</TableHead>
            <TableHead scope="col">Additional fields</TableHead>
            <TableHead scope="col">Disposition</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.map((row) => (
            <TableRow key={row.row}>
              <TableCell className="tabular-nums">{row.row}</TableCell>
              <TableCell className="max-w-48 whitespace-normal break-words">{row.name}</TableCell>
              <TableCell className="max-w-60 whitespace-normal break-words">
                <p>{row.phone}</p><p>{row.email}</p>{!row.phone && !row.email && "—"}
              </TableCell>
              <TableCell>
                {Object.keys(row.customFields ?? {}).length ? <Disclosure label="View fields">
                  <dl className="grid gap-1 whitespace-normal break-words">{Object.entries(row.customFields ?? {}).map(([key, value]) =>
                    <div key={key}><dt className="font-medium">{key}</dt><dd>{value}</dd></div>)}</dl></Disclosure> : "—"}
              </TableCell>
              <TableCell className="max-w-64 whitespace-normal">
                {badge(row.status)}<p className="mt-1 text-xs text-muted-foreground">{row.reason}</p>
              </TableCell>
            </TableRow>
          ))}
          {!visible.length && <TableRow><TableCell colSpan={5}>No rows match this filter.</TableCell></TableRow>}
        </TableBody>
      </Table>
      {pageCount > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">Page {page + 1} of {pageCount}</p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
            <Button type="button" variant="outline" size="sm" disabled={page >= pageCount - 1} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ContactImportForm({ countries }: { countries: { code: string; label: string }[] }) {
  const router = useRouter();
  const [file, setFile] = useState<File>();
  const [sheet, setSheet] = useState(1);
  const [inspection, setInspection] = useState<Inspect>();
  const [mode, setMode] = useState<"general" | "voice">("voice");
  const [ignored, setIgnored] = useState<number[]>([]);
  const [country, setCountry] = useState("");
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [preview, setPreview] = useState<ContactPreview>();
  const [receipt, setReceipt] = useState<ImportReceipt>();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function inspect(chosen: File, number: number) {
    setBusy("Reading file…");
    setFile(undefined);
    setInspection(undefined);
    setIgnored([]);
    setError("");
    setPreview(undefined);
    setReceipt(undefined);
    try {
      const data = await requestImport<Inspect>(chosen, "inspect", { sheet: String(number) });
      setInspection(data);
      setFile(chosen);
      setSheet(number);
      setMapping(suggestMapping(data.headers));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not read the file.");
    } finally { setBusy(""); }
  }

  function upload(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0];
    event.target.value = "";
    if (!chosen) return;
    if (chosen.size > MAX_FILE_BYTES) { setFile(undefined); setInspection(undefined); setReceipt(undefined); setPreview(undefined); setError("Choose a file no larger than 2 MB."); return; }
    void inspect(chosen, 1);
  }

  async function buildPreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || busy) return;
    setReceipt(undefined);
    setPreview(undefined);
    const options = importOptions.safeParse({ country, sheet, mapping, mode, ignored });
    if (!options.success) {
      setError(country ? options.error.issues[0].message : "Choose the country to use for local phone numbers.");
      return;
    }

    setBusy("Checking contacts…");
    setError("");
    try { setPreview(await requestImport<ContactPreview>(file, "preview", { options: JSON.stringify(options.data) })); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Could not build the preview."); }
    finally { setBusy(""); }
  }

  async function confirm() {
    if (!file || !preview || busy) return;
    setBusy("Importing contacts…");
    setError("");
    try {
      setReceipt(await requestImport<ImportReceipt>(file, "confirm", { token: preview.token }));
      setPreview(undefined);
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not confirm the import.");
    } finally { setBusy(""); }
  }

  function updateMapping(field: ContactField, value: string) {
    setMapping({ ...mapping, [field]: value === "skip" ? undefined : Number(value) });
    setPreview(undefined);
    setReceipt(undefined);
  }

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle><h2>Source file and column mapping</h2></CardTitle>
          <CardDescription>Choose a worksheet and match its columns to lead fields. PAI suggests mappings from familiar column names.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="grid gap-4" onSubmit={buildPreview}>
            <FieldGroup className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="import-mode">Import purpose</FieldLabel>
                <Select value={mode} disabled={!!busy} onValueChange={(value) => {
                  setMode(value === "voice" ? "voice" : "general"); setPreview(undefined); setReceipt(undefined);
                }}>
                  <SelectTrigger id="import-mode"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectGroup><SelectItem value="voice">Voice campaign audience</SelectItem>
                    <SelectItem value="general">General lead list</SelectItem></SelectGroup></SelectContent>
                </Select>
                <FieldDescription>{mode === "voice" ? "Each contact needs a name and phone number." : "Provide a phone number or email address."} <a className="lead-link" href="/contact-template.csv" download>Download CSV template</a> <span aria-hidden="true"> · </span><a className="lead-link" href="/paytm-demat-rehearsal.csv" download>Download Paytm demo contacts</a></FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="contacts-file">Contact file</FieldLabel>
                <Input id="contacts-file" type="file" accept=".csv,.xlsx" disabled={!!busy} onChange={upload}
                  aria-describedby="contacts-file-help" />
                <FieldDescription id="contacts-file-help">UTF-8 CSV or Excel .xlsx. Up to 2 MB, 1,000 rows, and 60 columns.</FieldDescription>
                {file && <p className="break-all text-sm font-medium">{file.name}</p>}
              </Field>
              {inspection && inspection.sheets.length > 1 && (
                <Field>
                  <FieldLabel htmlFor="contacts-sheet">Worksheet</FieldLabel>
                  <Select value={String(sheet)} disabled={!!busy}
                    onValueChange={(value) => { if (file) void inspect(file, Number(value)); }}>
                    <SelectTrigger id="contacts-sheet" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent><SelectGroup>{inspection.sheets.map((name, index) => (
                      <SelectItem key={index} value={String(index + 1)}>{name}</SelectItem>
                    ))}</SelectGroup></SelectContent>
                  </Select>
                </Field>
              )}
              <Field>
                <FieldLabel htmlFor="contacts-country">Default phone country</FieldLabel>
                <Select value={country} disabled={!!busy}
                  onValueChange={(value) => { setCountry(value); setPreview(undefined); setReceipt(undefined); }}>
                  <SelectTrigger id="contacts-country" className="w-full"><SelectValue placeholder="Choose a country" /></SelectTrigger>
                  <SelectContent><SelectGroup>{countries.map(({ code, label }) => (
                    <SelectItem key={code} value={code}>{label}</SelectItem>
                  ))}</SelectGroup></SelectContent>
                </Select>
                <FieldDescription>Used for numbers without an international prefix.</FieldDescription>
              </Field>
            </FieldGroup>
            {inspection && !inspection.rowCount && <Alert><AlertDescription>
              This sheet has no contacts under the first-row headers. Choose another sheet or upload a corrected file.
            </AlertDescription></Alert>}
            {inspection && inspection.rowCount > 0 && (
              <FieldGroup className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {(Object.keys(contactFields) as ContactField[]).map((field) => (
                  <Field key={field}>
                    <FieldLabel htmlFor={`contact-map-${field}`}>{contactFields[field]}</FieldLabel>
                    <Select value={mapping[field] === undefined ? "skip" : String(mapping[field])}
                      disabled={!!busy} onValueChange={(value) => updateMapping(field, value)}>
                      <SelectTrigger id={`contact-map-${field}`} className="w-full"><SelectValue /></SelectTrigger>
                      <SelectContent><SelectGroup>
                        <SelectItem value="skip">Skip field</SelectItem>
                        {inspection.headers.map((header, index) => (
                          <SelectItem key={index} value={String(index)} disabled={isSensitiveColumn(header)}>{header} (column {index + 1})</SelectItem>
                        ))}
                      </SelectGroup></SelectContent>
                    </Select>
                  </Field>
                ))}
              </FieldGroup>
            )}
            {inspection && extraColumns(inspection.headers, mapping).length > 0 && <fieldset disabled={!!busy}>
              <legend className="mb-2 font-medium">Additional lead fields</legend>
              <p className="mb-2 text-sm text-muted-foreground">Keep selected columns on the lead profile. Remove any sensitive data before uploading.</p>
              {extraColumns(inspection.headers, mapping).some(f => f.privateField && /pin/i.test(f.label)) &&
                <p>PIN fields are excluded. If the column contains only postal addresses, rename it to Postal Code and upload again. Never import payment or login PINs.</p>}
              <div className="flex flex-wrap gap-3">{extraColumns(inspection.headers, mapping).map(({ index, label, privateField }) =>
                <Field orientation="horizontal" key={index} data-disabled={privateField || !!busy}
                  className="w-fit max-w-full rounded-xl border px-3 has-[[data-state=checked]]:border-ring has-[[data-state=checked]]:bg-accent">
                  <Checkbox id={"extra-" + index} disabled={privateField || !!busy} checked={!privateField && !ignored.includes(index)} onCheckedChange={(checked) => {
                    setIgnored(checked === true ? ignored.filter((item) => item !== index) : [...ignored, index]);
                    setPreview(undefined); setReceipt(undefined);
                  }} />
                  <FieldLabel htmlFor={"extra-" + index} className="min-h-11 cursor-pointer [overflow-wrap:anywhere]">{label}{privateField && " (excluded)"}</FieldLabel>
                </Field>)}</div>
            </fieldset>}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={!inspection?.rowCount || !!busy}>Preview contacts</Button>
              {busy && <p role="status" className="text-sm text-muted-foreground">{busy}</p>}
            </div>
          </form>
        </CardContent>
      </Card>
      {error && <Alert variant="destructive" role="alert"><AlertDescription>{error}</AlertDescription></Alert>}
      {preview && (
        <Card>
          <CardHeader>
            <CardTitle><h2>Review contacts</h2></CardTitle>
            <CardDescription>PAI checks phone and email formatting and matches exact contact details. Correct rows marked for review in the source file and upload it again.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-5">
            {preview.summary.review > 0 && <Button type="button" variant="outline" onClick={() => downloadReview(preview)}>Download review report</Button>}
            <ReviewTable key={preview.token} preview={preview} />
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" disabled={!preview.summary.ready || !!busy} onClick={confirm}>
                Import {preview.summary.ready} {preview.summary.ready === 1 ? "contact" : "contacts"}
              </Button>
              <p className="text-sm text-muted-foreground">Existing Do Not Call entries still apply to imported numbers.</p>
            </div>
          </CardContent>
        </Card>
      )}
      {receipt && (
        <Alert>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <p role="status">{receipt.imported} imported, {receipt.duplicate} duplicates skipped, {receipt.review} held for review.</p>
            <Button asChild variant="outline" size="sm"><Link href={"/leads?batch=" + receipt.batchId}>View imported leads</Link></Button>
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}
