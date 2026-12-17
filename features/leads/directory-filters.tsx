"use client";

import Form from "next/form";
import { ChoiceSelect } from "@/components/choice-select";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/ssr/MagnifyingGlass";
import { FunnelIcon as ListFilter } from "@phosphor-icons/react/dist/ssr/Funnel";
import { XIcon as X } from "@phosphor-icons/react/dist/ssr/X";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { getLeadPage } from "./data";
import { type AudienceFilters, filterQuery, voiceLabels } from "./filters";
import { leadLabel } from "./lead-table";

type Page = NonNullable<Awaited<ReturnType<typeof getLeadPage>>>;
type Props = Pick<Page, "stages" | "products" | "sources" | "batches"> & {
  campaigns: Page["attributed"];
  filters: AudienceFilters;
  sort: string;
};

const shortDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const choices = (values: string[]) => values.map((value) => [value, leadLabel(value)]);

function FilterSelect({ name, label, options, value, form, compact = false, any = "All" }: {
  name: string; label: string; options: string[][]; value: string;
  form?: string; compact?: boolean; any?: string | null;
}) {
  const id = useId();
  return <Field className="min-w-0">
    <FieldLabel htmlFor={id} className={compact ? "sr-only" : undefined}>{label}</FieldLabel>
    <ChoiceSelect id={id} name={name} form={form} defaultValue={value}
      className={compact ? "mobile-tap w-full min-w-0" : "min-h-11 w-full min-w-0"}
      options={any === null ? options : [["", any], ...options]} />
  </Field>;
}

function SearchField({ id, query, timerRef }: {
  id: string; query: string; timerRef: React.RefObject<ReturnType<typeof setTimeout> | undefined>;
}) {
  const [pending, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (input.current && input.current !== document.activeElement) input.current.value = query;
  }, [query]);

  function schedule(field: HTMLInputElement) {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => startTransition(() => field.form?.requestSubmit()), field.value ? 250 : 0);
  }

  return <Field className="col-span-2 min-w-0 @3xl/leads:col-span-1">
    <FieldLabel htmlFor={id} className="sr-only">Search leads</FieldLabel>
    <InputGroup className="h-11 rounded-lg border-control bg-card @3xl/leads:h-[2.375rem]">
      <InputGroupInput ref={input} id={id} type="search" name="q" autoComplete="off" maxLength={160} defaultValue={query}
        placeholder="Name, phone or email" onCompositionStart={() => clearTimeout(timerRef.current)}
        onCompositionEnd={event => schedule(event.currentTarget)}
        onChange={event => { if (!(event.nativeEvent as InputEvent).isComposing) schedule(event.currentTarget); }} />
      <InputGroupAddon>{pending ? <Spinner aria-label="Searching" /> :
        <MagnifyingGlassIcon weight="duotone" aria-hidden="true" />}</InputGroupAddon>
    </InputGroup>
  </Field>;
}

export function DirectoryFilters({ filters, sort, stages, products, sources, batches, campaigns }: Props) {
  const form = useId();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const [open, setOpen] = useState(false);
  const advanced = {
    source: filters.source, voice: filters.voice, batch: filters.batch, campaign: filters.campaign,
    from: filters.from, to: filters.to, sort,
  };
  const advancedCount = Object.entries(advanced)
    .filter(([key, value]) => key === "sort" ? value !== "newest" : Boolean(value)).length;
  const batchOptions = batches.map(({ id, name, createdAt }) => [id, name + " · " + shortDate.format(createdAt)]);
  if (filters.batch && !batchOptions.some(([id]) => id === filters.batch)) batchOptions.push([filters.batch, "Selected import"]);
  const groups = [
    { name: "source", label: "Source", options: choices(sources) },
    { name: "voice", label: "Outbound dry run", options: Object.entries(voiceLabels)
      .filter(([key]) => key !== "no_voice_consent" || filters.voice === key) },
    { name: "batch", label: "Import batch", options: batchOptions },
    { name: "campaign", label: "Attributed campaign", options: campaigns.map(({ id, name }) => [id, name]) },
  ] as const;

  return <div className="@container/leads min-w-0">
    <Form id={form} scroll={false} replace onSubmit={() => {
      clearTimeout(timer.current);
      // Keep the sheet inputs mounted until the form has been serialized.
      if (open) requestAnimationFrame(() => setOpen(false));
    }} action="/leads" aria-label="Filter leads"
      className="grid grid-cols-2 items-center gap-2 @3xl/leads:grid-cols-[minmax(12rem,1fr)_minmax(0,8.5rem)_minmax(0,9rem)_auto_auto_auto]">
      <SearchField id={form + "-search"} query={filters.q ?? ""} timerRef={timer} />
      <FilterSelect name="stage" label="Stage" any="All stages" options={choices(stages)} value={filters.stage ?? ""} compact />
      <FilterSelect name="product" label="Product" any="All products" options={choices(products)} value={filters.product ?? ""} compact />
      <Button type="submit" variant="secondary" className="h-11 @3xl/leads:h-[2.375rem]">Apply</Button>
      <Sheet open={open} onOpenChange={value => { clearTimeout(timer.current); setOpen(value); }}>
        <SheetTrigger asChild>
          <Button type="button" variant="outline" className="h-11 @3xl/leads:h-[2.375rem]">
            <ListFilter weight="duotone" aria-hidden="true" data-icon="inline-start" /> Filters{advancedCount > 0 && ` (${advancedCount})`}
          </Button>
        </SheetTrigger>
        <SheetContent className="w-full gap-0">
          <SheetHeader className="pr-16">
            <SheetTitle>Lead filters</SheetTitle>
            <SheetDescription>Refine your results by source, outbound status, campaign or date.</SheetDescription>
          </SheetHeader>
          {open && <FieldGroup className="min-h-0 flex-1 gap-4 overflow-y-auto px-6 py-1">
            {groups.map(({ name, label, options }) => <FilterSelect key={name} name={name} label={label}
              form={form} options={options} value={filters[name] ?? ""} />)}
            {(["from", "to"] as const).map((name) => <Field key={name}>
              <FieldLabel htmlFor={form + "-" + name}>{name === "from" ? "Received from (IST)" : "Received through (IST)"}</FieldLabel>
              <Input type="date" id={form + "-" + name} name={name} form={form} defaultValue={filters[name]} className="h-11" />
            </Field>)}
            <FilterSelect name="sort" label="Sort by" form={form} value={sort} any={null}
              options={[["newest", "Newest first"], ["oldest", "Oldest first"], ["score", "Highest score"]]} />
          </FieldGroup>}
          <SheetFooter className="border-t"><Button type="submit" form={form} className="min-h-11">Apply filters</Button></SheetFooter>
        </SheetContent>
      </Sheet>
      {!open && Object.entries(advanced).map(([name, value]) => value &&
        <input key={name} type="hidden" name={name} value={value} />)}
      {(Object.keys(filters).length > 0 || sort !== "newest") &&
        <Button variant="ghost" asChild className="col-span-2 h-11 justify-self-start @3xl/leads:col-span-1 @3xl/leads:h-9">
          <Link href="/leads" onClick={() => clearTimeout(timer.current)}>Clear filters</Link>
        </Button>}
    </Form>
    {advancedCount > 0 && <div className="mt-3 flex flex-wrap gap-2" aria-label="Applied filters">
      {Object.entries(advanced).map(([key, value]) => {
        if (!value || (key === "sort" && value === "newest")) return null;
        const query = new URLSearchParams(filterQuery(filters));
        if (sort !== "newest") query.set("sort", sort);
        query.delete(key);
        const group = groups.find((item) => item.name === key);
        const label = group?.label ?? ({ from: "From", to: "Through", sort: "Order" }[key] ?? key);
        const text = group?.options.find(([id]) => id === value)?.[1] ??
          (value === "score" ? "Highest score" : value === "oldest" ? "Oldest first" : value);
        return <Button key={key} asChild size="sm" variant="secondary" className="mobile-tap max-w-full">
          <Link href={"/leads?" + query.toString()} aria-label={"Remove " + label + " filter, " + text}>
            <span className="truncate">{label} · {text}</span><X weight="bold" aria-hidden="true" data-icon="inline-end" />
          </Link>
        </Button>;
      })}
    </div>}
  </div>;
}
