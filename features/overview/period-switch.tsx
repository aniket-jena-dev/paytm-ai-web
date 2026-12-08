"use client";

import { useRouter } from "next/navigation";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

export function PeriodSwitch({ days }: { days: 7 | 30 }) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();

  return (
    <LayoutGroup>
      <ToggleGroup type="single" variant="outline" size="sm" spacing={0}
        aria-label="Overview period" value={String(days)} onValueChange={(value) => {
          if (value) router.push("/overview?period=" + value, { scroll: false });
        }}>
        {([7, 30] as const).map((period) => (
          <ToggleGroupItem key={period} value={String(period)} className="relative isolate">
            {days === period && !reduceMotion && (
              <motion.span className="period-indicator" layoutId="overview-period"
                initial={false} transition={{ duration: 0.18, ease: "easeOut" }} aria-hidden="true" />
            )}
            {period} days
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </LayoutGroup>
  );
}
