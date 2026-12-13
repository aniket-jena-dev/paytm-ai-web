"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useRecording } from "./recording-player";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/disclosure";
import { estimateCues, timestamp, type Cue, type Turn } from "./timing";

export function Transcript({ src, turns, agent, seconds }: {
  src?: string; turns: Turn[]; agent: string; seconds: number;
}) {
  const path = usePathname();
  const state = useRecording(src ?? "");
  const [analysis, setAnalysis] = useState<{ src: string; cues: Cue[] }>();
  useEffect(() => {
    if (!src) return;
    const controller = new AbortController();
    async function read(url: string) {
      const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
      if (!res.ok || Number(res.headers.get("content-length")) > 40_000_000) throw Error();
      const buffer = await res.arrayBuffer();
      if (!controller.signal.aborted) setAnalysis({ src: url, cues: estimateCues(buffer, turns) });
    }
    read(src).catch(() => { if (!controller.signal.aborted) setAnalysis({ src, cues: [] }); });
    return () => controller.abort();
  }, [src, turns]);
  const cues = analysis && analysis.src === src ? analysis.cues : undefined;
  const now = state.active ? state.position : -1;
  return <div className="grid gap-2">
    {src && <p className="text-xs text-muted-foreground">{!cues ? "Locating speakers…" : cues.length
      ? "Estimated from stereo audio. Select a timed line to play from there." : "Speaker timings unavailable."}</p>}
    <ol className="divide-y">{turns.map((turn, index) => {
      const start = cues?.find(cue => cue.index === index)?.start;
      const current = cues?.some(cue => cue.index === index && now >= cue.start && now < cue.end);
      const text = <><span className="flex flex-wrap items-center gap-2 font-medium text-secondary-foreground group-aria-[current=time]:text-accent-foreground">
        {turn.speaker === "agent" ? agent : "Caller"}{turn.interrupted && " (interrupted)"}
        {start !== undefined && <span className="text-xs tabular-nums">{timestamp(start)}</span>}
        {current && state.playing && <span className="sr-only">Speaking</span>}</span>
        <span className="leading-relaxed">{turn.text}</span></>;
      const style = "grid w-full gap-1 rounded-lg p-3 text-left [overflow-wrap:anywhere] @lg/transcript:grid-cols-[9rem_1fr]";
      return <li key={index} className="group @container/transcript" aria-current={current ? "time" : undefined}>
        {src && start !== undefined ? <Button type="button" variant={current ? "secondary" : "ghost"}
          onClick={() => state.toggle({ src, path, label: agent, seconds }, start)}
          className={style + " h-auto items-start justify-stretch whitespace-normal font-normal" + (current ? " ring-1 ring-inset ring-ring" : "")}>{text}</Button>
          : <div className={style}>{text}</div>}
      </li>;
    })}</ol>
  </div>;
}

export function LeadTranscript(props: Parameters<typeof Transcript>[0]) {
  return <Disclosure label="View transcript"><Transcript {...props} /></Disclosure>;
}
