"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function RefreshCall() {
  const router = useRouter();
  useEffect(() => {
    const pending = [2000, 5000, 10000, 20000, 35000, 60000].map((ms) =>
      window.setTimeout(() => { if (!document.hidden) router.refresh(); }, ms));
    return () => pending.forEach((timer) => window.clearTimeout(timer));
  }, [router]);
  return <p role="status" className="text-muted-foreground">Checking for the final call results…</p>;
}
