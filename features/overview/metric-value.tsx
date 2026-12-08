"use client";

import CountUp from "@/components/CountUp";

const formatNumber = new Intl.NumberFormat("en-IN");

export function MetricValue({ value }: { value: number }) {
  return (
    <>
      <span className="sr-only">{formatNumber.format(value)}</span>
      <CountUp value={value} />
    </>
  );
}
