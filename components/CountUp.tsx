"use client";

import { animate, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

const formatNumber = new Intl.NumberFormat("en-IN");

// Adapted from React Bits Count Up. PAI animates integer updates only.
export default function CountUp({ value }: { value: number }) {
  const output = useRef<HTMLSpanElement>(null);
  const current = useRef(value);
  const [initialValue] = useState(value);
  const reduced = useReducedMotion();

  useEffect(() => {
    const element = output.current;
    if (!element) return;
    if (reduced || current.current === value) {
      current.current = value;
      element.textContent = formatNumber.format(value);
      return;
    }
    const controls = animate(current.current, value, {
      duration: 0.22,
      ease: "easeOut",
      onUpdate(latest) {
        current.current = latest;
        element.textContent = formatNumber.format(Math.round(latest));
      },
    });
    return () => controls.stop();
  }, [value, reduced]);

  return <span ref={output} aria-hidden="true">{formatNumber.format(initialValue)}</span>;
}
