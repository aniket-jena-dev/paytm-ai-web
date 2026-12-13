"use client";

import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export function RefreshCall() {
  const router = useRouter();
  const [attempt, retry] = useState(0);
  const [last, setLast] = useState("");
  useEffect(() => {
    function refresh() {
      if (document.hidden) return;
      setLast(new Date().toLocaleTimeString());
      router.refresh();
    }
    const timers = [2, 5, 10, 20, 35, 60].map(seconds => window.setTimeout(refresh, seconds * 1000));
    document.addEventListener("visibilitychange", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      timers.forEach(clearTimeout);
    };
  }, [router, attempt]);
  return <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
    {last ? "Last checked " + last : "Waiting for call results…"}
    <Button variant="outline" size="sm" onClick={() => { router.refresh(); retry(n => n + 1); }}>Retry</Button>
  </div>;
}
