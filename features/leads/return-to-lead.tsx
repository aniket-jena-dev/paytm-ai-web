"use client";

import { useEffect } from "react";

export function ReturnToLead() {
  useEffect(() => {
    const id = location.hash.match(/^#lead-([a-f0-9-]{36})$/)?.[1];
    if (!id) return;
    for (const row of document.querySelectorAll<HTMLElement>('[data-lead="' + id + '"]')) {
      if (!row.getClientRects().length) continue;
      row.focus({ preventScroll: true });
      row.scrollIntoView({ block: "nearest" });
      break;
    }
  }, []);
  return null;
}
