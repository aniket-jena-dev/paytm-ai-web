"use client";

import { useTheme } from "next-themes";
import { MoonIcon } from "@phosphor-icons/react/dist/ssr/Moon";
import { SunIcon } from "@phosphor-icons/react/dist/ssr/Sun";
import { Button } from "@/components/ui/button";

export function Brand({ href = "#top" }: { href?: string }) {
  return <a href={href} className="pai-brand" aria-label="PAI home">
    <svg viewBox="0 0 36 36" width="36" height="36" aria-hidden>
      <path d="M4 15v6m7-13v20m7-25v30m7-23v16m7-12v8" fill="none" stroke="var(--pink)" strokeWidth="4.6" strokeLinecap="round" />
    </svg>PAI
  </a>;
}

export function ThemeToggle() {
  const { setTheme, resolvedTheme } = useTheme();
  return (
    <Button size="icon" variant="ghost" type="button" aria-label="Toggle color theme"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
      <MoonIcon className="size-5 dark:hidden" aria-hidden />
      <SunIcon className="hidden size-5 dark:block" aria-hidden />
    </Button>
  );
}
