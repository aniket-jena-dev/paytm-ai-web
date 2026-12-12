"use client";

import type { ReactNode } from "react";
import { CaretDownIcon } from "@phosphor-icons/react/dist/ssr/CaretDown";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

export function Disclosure({ label, children, className, keepMounted }: {
  label: string; children: ReactNode; className?: string; keepMounted?: true;
}) {
  return <Collapsible className={className}>
    <CollapsibleTrigger asChild>
      <Button type="button" size="sm" variant="ghost" className="group/disclosure h-auto min-h-9 max-w-full whitespace-normal text-left">
        <CaretDownIcon weight="bold" aria-hidden="true" className="motion-safe:transition-transform group-aria-expanded/disclosure:rotate-180" />
        {label}
      </Button>
    </CollapsibleTrigger>
    <CollapsibleContent forceMount={keepMounted} className="data-[state=closed]:hidden motion-safe:data-[state=open]:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1">
      {children}
    </CollapsibleContent>
  </Collapsible>;
}
