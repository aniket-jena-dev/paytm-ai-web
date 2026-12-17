"use client";

import { useState } from "react";

const label = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const format = new Intl.NumberFormat("en-IN");

export function IntakeChart({ series }: { series: { date: string; count: number }[] }) {
  const [selected, select] = useState(series.length - 1);
  const max = Math.max(...series.map(point => point.count));
  if (!max) return <p className="grid min-h-44 place-items-center text-muted-foreground">No leads received in this period.</p>;
  const title = (i: number) => label.format(new Date(series[i].date));
  const current = series[selected].count;
  const description = title(selected) + " · " + format.format(current) + (current === 1 ? " lead" : " leads");
  return <div className="intake-chart">
    <div className="flex items-baseline justify-between gap-2">
      <output>{description}</output>
      <span>Daily high · {format.format(max)}</span>
    </div>
    <div className="intake-bars" role="slider" tabIndex={0} aria-label="Leads by date"
      aria-valuemin={1} aria-valuemax={series.length} aria-valuenow={selected + 1} aria-valuetext={description}
      onKeyDown={event => {
        const target = { ArrowRight: selected + 1, ArrowLeft: selected - 1, ArrowUp: selected + 1,
          ArrowDown: selected - 1, Home: 0, End: series.length - 1 };
        if (!Object.hasOwn(target, event.key)) return;
        event.preventDefault();
        select(Math.max(0, Math.min(series.length - 1, target[event.key as keyof typeof target])));
      }}>
      {series.map(({ date, count }, index) =>
        <div key={date} data-selected={index === selected} onPointerEnter={() => select(index)} onPointerDown={() => select(index)}>
          <span style={{ height: count ? `max(3px, ${count / max * 100}%)` : 0 }} />
        </div>)}
    </div>
    <div className="flex justify-between">{[0, Math.floor(series.length / 2), series.length - 1].map(i => <span key={i}>{title(i)}</span>)}</div>
  </div>;
}
