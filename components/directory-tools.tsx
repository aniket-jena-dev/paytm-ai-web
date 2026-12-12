import Form from "next/form";
import Link from "next/link";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

type Values = Record<string, string>;
type Choice = { name: string; label: string; options: Record<string, string> };

export function DirectorySearch({ path, placeholder, values, filters, fixed = {} }: {
  path: string; placeholder: string; values: Values; filters: Choice[]; fixed?: Values;
}) {
  return <Form action={path} key={JSON.stringify(values)} aria-label={placeholder} className="@container/search">
    {Object.entries(fixed).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
    <FieldGroup className="flex-row flex-wrap items-center gap-2">
      <Field className="min-w-0 basis-full @2xl/search:min-w-48 @2xl/search:flex-1">
        <FieldLabel htmlFor="directory-search" className="sr-only">{placeholder}</FieldLabel>
        <Input id="directory-search" name="q" defaultValue={values.q} placeholder={placeholder}
          type="search" maxLength={100} className="mobile-tap" />
      </Field>
      {filters.map(({ name, label, options }) => <Field key={name} className="w-auto min-w-0 grow @2xl/search:grow-0">
        <FieldLabel htmlFor={name} className="sr-only">{label}</FieldLabel>
        <select id={name} name={name} defaultValue={values[name]}
          className="mobile-tap h-9 w-full rounded-lg border border-control bg-card px-2 text-sm">
          <option value="">{label}</option>
          {Object.entries(options).map(([key, title]) => <option value={key} key={key}>{title}</option>)}
        </select>
      </Field>)}
      <Button variant="secondary" className="mobile-tap grow @2xl/search:grow-0"><Search data-icon="inline-start" />Search</Button>
      {Object.values({...fixed, ...values}).some(Boolean) && <Button variant="ghost" asChild className="mobile-tap">
        <Link href={path}>Clear</Link>
      </Button>}
    </FieldGroup>
  </Form>;
}

export function DirectoryPages({ path, values, page, more, label }: {
  path: string; values: Values; page: number; more: boolean; label: string;
}) {
  if (!more && page === 1) return null;
  const href = (n: number) => path + "?" + new URLSearchParams({ ...values, page: String(n) });
  return <nav className="lead-pagination" aria-label={label}>
    {page > 1 && <Button variant="outline" asChild className="mobile-tap"><Link href={href(page - 1)}>Previous</Link></Button>}
    <span className="tabular-nums">Page {page}</span>
    {more && <Button variant="outline" asChild className="mobile-tap"><Link href={href(page + 1)}>Next</Link></Button>}
  </nav>;
}
