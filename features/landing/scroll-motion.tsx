"use client";

import { useEffect } from "react";

export function ScrollMotion() {
  useEffect(() => {
    const root = document.querySelector(".landing");
    if (!root || !("IntersectionObserver" in window)) return;
    const once = new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        target.setAttribute("data-in-view", "");
        once.unobserve(target);
      }
    }, { rootMargin: "0px 0px -8% 0px" });
    // Only animate on entry. Content is readable on the server, when jumping
    // straight to a deep link and when animations are disabled.
    root.querySelectorAll(".pai-tour, .pai-use-case, .pai-start, .pai-security, .pai-chapter").forEach(el => once.observe(el));
    const mast = root.querySelector(".pai-mast");
    const threshold = new IntersectionObserver(([entry]) => {
      mast?.toggleAttribute("data-scrolled", !entry.isIntersecting);
    });
    const top = root.querySelector(".pai-origin");
    if (top) threshold.observe(top);
    return () => {
      once.disconnect();
      threshold.disconnect();
    };
  }, []);
  return <span className="pai-origin" aria-hidden />;
}
