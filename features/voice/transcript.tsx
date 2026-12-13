"use client";

import { useMemo } from "react";
import { usePathname } from "next/navigation";
import { useRecording } from "./recording-player";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/disclosure";
import { possiblyIncomplete, timestamp, type Cue, type Turn } from "./timing";

export function Transcript({ src, turns, agent, seconds, estimates }: {
  estimates?: Cue[];
  src?: string; turns: Turn[]; agent: string; seconds: number;
}) {
  const path = usePathname();
  const state = useRecording(src ?? "");
  const captured = useMemo(() => turns.flatMap((turn, index): Cue[] =>
    turn.startMs !== undefined && turn.endMs !== undefined && turn.startMs < turn.endMs
      ? [{ index, start: turn.startMs / 1000, end: turn.endMs / 1000 }] : []), [turns]);
  const legacy = !turns.some(t => t.captured || t.startMs !== undefined);
  const cues = legacy ? estimates ?? (state.analysis?.src === src ? state.analysis?.cues : undefined) : captured;
  const starts = useMemo(() => {
    const map = new Map<number,number>();
    for (const cue of cues ?? []) if (!map.has(cue.index)) map.set(cue.index, cue.start);
    return map;
  }, [cues]);
  const incomplete = useMemo(() => possiblyIncomplete(turns), [turns]);
  const now = state.active ? state.position : -1;
  const active = new Set(cues?.filter(c => c.start <= now && now < c.end).map(c => c.index));
  return <div className="grid gap-2">
    {incomplete && <p role="status">This transcript may be incomplete. Check the audio for missing speech.</p>}
    {src && <p className="text-xs text-muted-foreground">{!cues ? "Play the recording to estimate speaker times." : cues.length
      ? (legacy ? "Estimated from stereo audio. " : "") + "Select a timed line to play from there." : "Speaker timings unavailable."}</p>}
    <ol className="divide-y">{turns.map((turn, index) => {
      const start = starts.get(index);
      const current = active.has(index);
      const text = <><span className="flex flex-wrap items-center gap-2 font-medium text-secondary-foreground group-aria-[current=time]:text-accent-foreground">
        {turn.speaker === "agent" ? agent : "Caller"}{turn.interrupted && " (interrupted)"}
        {start !== undefined && <span className="text-xs tabular-nums">{timestamp(start)}</span>}
        {current && state.playing && <span className="sr-only">Speaking</span>}</span>
        <span className="leading-relaxed">{turn.text}</span></>;
      const style = "grid w-full gap-1 rounded-lg p-3 text-left [overflow-wrap:anywhere] @lg/transcript:grid-cols-[9rem_1fr]";
      return <li key={index} className="group @container/transcript" aria-current={current ? "time" : undefined}>
        {src && start !== undefined ? <Button type="button" variant={current ? "secondary" : "ghost"}
          onClick={() => state.toggle({ src, path, label: agent, seconds, turns: estimates ? undefined : turns }, start)}
          className={style + " h-auto items-start justify-stretch whitespace-normal font-normal" + (current ? " ring-1 ring-inset ring-ring" : "")}>{text}</Button>
          : <div className={style}>{text}</div>}
      </li>;
    })}</ol>
  </div>;
}

export function LeadTranscript(props: Parameters<typeof Transcript>[0]) {
  return <Disclosure label="View transcript"><Transcript {...props} /></Disclosure>;
}
