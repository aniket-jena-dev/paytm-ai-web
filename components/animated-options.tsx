"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

// React Bits AnimatedList (TS/Tailwind), adapted to Radix's focus, typeahead
// and scroll viewport. Only animate the visible entrance and focus indicator.
export function AnimatedOptions({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const items = root.querySelectorAll<HTMLElement>('[role="option"], [role^="menuitem"]');
    const indicator = root.querySelector<HTMLElement>("[data-indicator]");
    if (!indicator) return;
    const update = () => {
      const item = root.querySelector<HTMLElement>("[data-highlighted]");
      indicator.style.opacity = item ? "1" : "0";
      if (!item) return;
      indicator.style.height = item.offsetHeight + "px";
      indicator.style.transform = "translate3d(0," + item.offsetTop + "px,0)";
    };
    items.forEach((item, i) => {
      if (i < 8) item.animate([{ opacity: 0.5, transform: "translate3d(0,4px,0)" }, { opacity: 1, transform: "none" }],
        { duration: 130, delay: i * 10, easing: "cubic-bezier(.2,.8,.3,1)" });
    });
    const observer = new MutationObserver(update);
    observer.observe(root, { subtree: true, attributes: true, attributeFilter: ["data-highlighted"] });
    update();
    return () => observer.disconnect();
  }, []);
  return <div ref={ref} className="relative isolate">
    <span aria-hidden="true" data-indicator="" className="pointer-events-none absolute inset-x-1.5 top-0 -z-1 rounded-lg bg-accent opacity-0 motion-safe:transition-[transform,height,opacity] motion-safe:duration-150" />
    {children}
  </div>;
}
