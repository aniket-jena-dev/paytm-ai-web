"use client";

import { useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CheckIcon as Check } from "@phosphor-icons/react/dist/ssr/Check";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Spinner } from "@/components/ui/spinner";

export function OverviewFrame({ days, children }: { days: 7 | 30; children: ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <>
      <header className="page-heading overview-heading">
        <div><h1 tabIndex={-1} data-page-path="/overview">Overview</h1><p>Track acquisition and onboarding.</p></div>
        <div className="overview-range">
          <ToggleGroup type="single" variant="outline" size="sm" spacing={0} aria-label="Overview period"
            value={String(days)} onValueChange={(value) => {
              if (value) startTransition(() => router.push("/overview?period=" + value, { scroll: false }));
            }}>
            {([7, 30] as const).map((period) => (
              <ToggleGroupItem key={period} value={String(period)} className="mobile-tap period-option">
                <span className="period-check" aria-hidden="true">
                  {days === period && (pending ? <Spinner /> : <Check weight="bold" aria-hidden="true" />)}
                </span>
                {period} days
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <span className="sr-only" role="status">{pending ? "Updating overview" : ""}</span>
        </div>
      </header>
      <div aria-busy={pending}>{children}</div>
    </>
  );
}
