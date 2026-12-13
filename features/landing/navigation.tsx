"use client";

import { useTheme } from "next-themes";
import { useRef } from "react";
import { ListIcon } from "@phosphor-icons/react/dist/ssr/List";
import { MoonIcon } from "@phosphor-icons/react/dist/ssr/Moon";
import { SunIcon } from "@phosphor-icons/react/dist/ssr/Sun";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const links = [["Product", "#how-it-works"], ["Voice demo", "#voice-demo"], ["Use cases", "#use-cases"], ["Security", "#security"], ["FAQ", "#faq"]];

export function Brand() {
  return <a href="#top" className="pai-brand" aria-label="PAI home">
    <svg viewBox="0 0 36 36" width="36" height="36" aria-hidden>
      <path d="M4 15v6m7-13v20m7-25v30m7-23v16m7-12v8" fill="none" stroke="var(--pink)" strokeWidth="4.6" strokeLinecap="round" />
    </svg>PAI
  </a>;
}

export function Navigation({ children }: { children: React.ReactNode }) {
  const { setTheme, resolvedTheme } = useTheme();
  const destination = useRef<string | null>(null);
  return <header className="pai-mast"><div className="pai-wrap pai-nav">
    <Brand />
    <nav aria-label="Main">{links.map(([text, href]) => <a key={href} href={href}>{text}</a>)}</nav>
    <div className="pai-actions">
      <Button size="icon" variant="ghost" aria-label="Toggle color theme" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
        <MoonIcon className="size-5 dark:hidden" aria-hidden /><SunIcon className="hidden size-5 dark:block" aria-hidden />
      </Button>
      {children}
      <Sheet>
        <SheetTrigger asChild><Button className="pai-menu" variant="ghost" size="icon" aria-label="Open menu"><ListIcon className="size-6" /></Button></SheetTrigger>
        <SheetContent aria-describedby={undefined} onCloseAutoFocus={event => {
          const id = destination.current;
          if (!id) return;
          destination.current = null;
          event.preventDefault();
          const target = document.getElementById(id);
          target?.focus({ preventScroll: true });
          target?.scrollIntoView();
        }}>
          <SheetHeader><SheetTitle>Explore PAI</SheetTitle></SheetHeader>
          <nav className="flex flex-col px-4" aria-label="Mobile">
            {links.map(([text, href]) => <SheetClose asChild key={href}>
              <a className="py-3" href={href} onClick={() => { destination.current = href.slice(1); }}>{text}</a>
            </SheetClose>)}
          </nav>
          <div className="flex flex-col items-start gap-4 px-4">{children}</div>
        </SheetContent>
      </Sheet>
    </div>
  </div></header>;
}
