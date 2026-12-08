"use client";

import Link from "next/link";
import { LayoutGroup, motion, useReducedMotion } from "framer-motion";

export function PeriodSwitch({ days }: { days: 7 | 30 }) {
  const reduceMotion = useReducedMotion();
  return (
    <LayoutGroup>
      <nav className="period-switch" aria-label="Overview period">
        {([7, 30] as const).map((period) => (
          <Link key={period} href={`/overview?period=${period}`}
            aria-current={days === period ? "true" : undefined} scroll={false}>
            {days === period && !reduceMotion && (
              <motion.span className="period-indicator" layoutId="overview-period"
                initial={false} transition={{ duration: 0.18, ease: "easeOut" }} aria-hidden="true" />
            )}
            <span className="period-label">{period} days</span>
          </Link>
        ))}
      </nav>
    </LayoutGroup>
  );
}
