"use client";

import CountUp from "@/components/CountUp";

const formatNumber = new Intl.NumberFormat("en-IN");

export function MetricValue({ value }: { value: number }) {
  return (
    <>
      <span className="sr-only">{formatNumber.format(value)}</span>
      <span aria-hidden="true">
        <CountUp to={value} from={value} duration={0.25} trigger="load" locale="en-IN" />
      </span>
    </>
  );
}
