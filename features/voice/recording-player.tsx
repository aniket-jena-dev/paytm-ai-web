"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { timestamp, type Cue, type Turn } from "./timing";
import { PauseIcon as Pause } from "@phosphor-icons/react/dist/ssr/Pause";
import { PlayIcon as Play } from "@phosphor-icons/react/dist/ssr/Play";
import { ArrowCounterClockwiseIcon as RotateCcw } from "@phosphor-icons/react/dist/ssr/ArrowCounterClockwise";
import { ArrowClockwiseIcon as RotateCw } from "@phosphor-icons/react/dist/ssr/ArrowClockwise";
import { SpeakerHighIcon as Volume2 } from "@phosphor-icons/react/dist/ssr/SpeakerHigh";
import { SpeakerSlashIcon as VolumeX } from "@phosphor-icons/react/dist/ssr/SpeakerSlash";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Slider } from "@/components/ui/slider";

const speeds = ["0.75", "1", "1.25", "1.5", "2"];

type Track = { src: string; label: string; path: string; seconds: number; turns?: Turn[] };
function usePlayback() {
  const audio = useRef<HTMLAudioElement>(null);
  const [track, setTrack] = useState<Track>();
  const [inline, setInline] = useState<string>();
  const [analysis, setAnalysis] = useState<{src: string; cues: Cue[]}>();
  const media = useRef<{ worker?: Worker; url?: string }>({});
  useEffect(() => {
    const handle = media.current;
    return () => release(handle);
  }, []);
  function release(handle: typeof media.current) {
    handle.worker?.terminate();
    if (handle.url) URL.revokeObjectURL(handle.url);
    handle.worker = undefined;
    handle.url = undefined;
  }
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [muted, changeMute] = useState(false);
  const [speed, changeSpeed] = useState("1");
  const [error, setError] = useState(false);

  function close() {
    const player = audio.current;
    player?.pause();
    player?.removeAttribute("src");
    player?.load();
    release(media.current);
    setAnalysis(undefined);
    setTrack(undefined);
    setDuration(0);
    setPosition(0);
    setLoading(false);
    setPlaying(false);
    setError(false);
  }

  function seek(value: number) {
    if (!audio.current || !track || media.current.worker) return;
    audio.current.currentTime = Math.max(0, Math.min(value, duration || track.seconds));
    setPosition(audio.current.currentTime);
  }
  async function toggle(next: Track, at?: number) {
    const player = audio.current;
    if (!player) return;
    const same = track?.src === next.src;
    if (same && at === undefined && !player.paused) {
      player.pause();
      return;
    }
    setTrack({ ...next, path: same ? next.path : location.pathname + location.search });
    if (!same || error) {
      player.pause();
      player.removeAttribute("src");
      player.load();
      release(media.current);
      setAnalysis(undefined);
      setDuration(0);
      setPosition(at ?? 0);
      if (next.turns?.length && !next.turns.some(t => t.captured || t.startMs !== undefined)) {
        setLoading(true);
        setError(false);
        const handle = media.current;
        const worker = new Worker(new URL("./legacy-audio.worker.ts", import.meta.url));
        handle.worker = worker;
        const finish = (blob?: Blob, cues: Cue[] = []) => {
          if (handle.worker !== worker) return;
          worker.terminate();
          handle.worker = undefined;
          setAnalysis({ src: next.src, cues });
          handle.url = blob && URL.createObjectURL(blob);
          player.src = handle.url ?? next.src;
          player.playbackRate = Number(speed);
          if (at !== undefined) player.currentTime = at;
          void player.play().catch(() => {
            if (player.paused) setLoading(false);
          });
        };
        worker.onmessage = e => finish(e.data.blob, e.data.cues);
        worker.onerror = () => finish();
        worker.postMessage({ src: new URL(next.src, location.origin).href, turns: next.turns });
        return;
      }
      player.src = next.src;
      player.playbackRate = Number(speed);
    }
    if (media.current.worker) return;
    if (at !== undefined) player.currentTime = at;
    setError(false);
    setLoading(player.paused);
    try { await player.play(); }
    catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      setError(true);
      setLoading(false);
    }
  }
  function setMuted(value: boolean) {
    if (audio.current) audio.current.muted = value;
    changeMute(value);
  }
  function setSpeed(value: string) {
    if (audio.current) audio.current.playbackRate = Number(value);
    changeSpeed(value);
  }

  const element = <audio ref={audio} preload="none"
    onDurationChange={e => setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
    onTimeUpdate={e => setPosition(e.currentTarget.currentTime)}
    onPlaying={() => { setPlaying(true); setLoading(false); }}
    onWaiting={() => setLoading(true)}
    onCanPlay={() => setLoading(false)}
    onPause={() => { setPlaying(false); setLoading(false); }}
    onError={() => { setError(true); setLoading(false); setPlaying(false); }} />;
  return { inline, setInline, analysis, track, position, playing, loading, duration, speed, muted, error, close, toggle, seek, setMuted, setSpeed, element };
}

const Playback = createContext<ReturnType<typeof usePlayback> | null>(null);

export function PlaybackProvider({ children }: { children: ReactNode }) {
  const state = usePlayback();
  const { track, playing, position, duration, close, toggle } = state;
  return <Playback.Provider value={state}>
    {state.element}
    {children}
    {track && state.inline !== track.src && <aside aria-label="Minimized recording"
      className="fixed right-3 bottom-3 z-40 flex w-[min(25rem,calc(100vw-1.5rem))] items-center gap-2 rounded-2xl border bg-card p-3 text-card-foreground shadow-lg">
      <Button size="icon" aria-label={playing ? "Pause recording" : "Play recording"} onClick={() => toggle(track)}>
        {playing ? <Pause weight="duotone" /> : <Play weight="duotone" />}</Button>
      <div className="grid min-w-0 flex-1"><Link className="truncate font-medium underline-offset-4 hover:underline" href={track.path}>{track.label}</Link>
        <span className="text-xs text-muted-foreground">{state.error ? "Recording unavailable" : timestamp(position) + " / " + timestamp(duration || track.seconds)}</span></div>
      <Button size="sm" variant="ghost" onClick={close}>Close</Button>
    </aside>}
  </Playback.Provider>;
}

export function useRecording(src: string) {
  const state = useContext(Playback);
  if (!state) throw Error("Recording requires a playback provider");
  return { ...state, active: state.track?.src === src };
}

export function RecordingPlayer({ src, label = "Recording", seconds = 0, actions, turns }: {
  src: string; label?: string; seconds?: number; actions?: ReactNode; turns?: Turn[];
}) {
  const path = usePathname();
  const state = useRecording(src);
  const { active, speed, muted, setSpeed, setMuted, toggle } = state;
  const playing = active && state.playing;
  const loading = active && state.loading;
  const duration = (active && state.duration) || seconds;
  const error = active && state.error;
  const position = active ? state.position : 0;
  const track = { src, label, seconds, path, turns };
  const { setInline } = state;
  useEffect(() => {
    if (!active) return;
    setInline(src);
    return () => setInline(undefined);
  }, [active, src, setInline]);
  function seek(value: number) {
    if (active) state.seek(value);
    else void toggle(track, Math.max(0, Math.min(duration, value)));
  }
  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-3">
        <Button type="button" size="icon" onClick={() => toggle(track)} aria-label={playing ? "Pause recording" : "Play recording"}
          disabled={loading && !playing}>
          {loading ? <Spinner /> : playing ? <Pause weight="duotone" aria-hidden="true" /> : <Play weight="duotone" aria-hidden="true" />}
        </Button>
        <Slider aria-label="Recording position"
          aria-valuetext={`${timestamp(position)} of ${timestamp(duration)}`}
          min={0} max={duration || 1} step={0.1} value={[position]} disabled={!duration || error}
          onValueChange={([next]) => seek(next)}
          className="min-h-9 min-w-0 flex-1" />
        <output className="shrink-0 text-xs tabular-nums text-muted-foreground">{timestamp(position)} / {duration ? timestamp(duration) : "—"}</output>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="outline" disabled={!duration || error}
          aria-label="Back 10 seconds" onClick={() => seek(position - 10)}><RotateCcw weight="duotone" aria-hidden="true" /> 10s</Button>
        <Button type="button" size="sm" variant="outline" disabled={!duration || error}
          aria-label="Forward 10 seconds" onClick={() => seek(position + 10)}><RotateCw weight="duotone" aria-hidden="true" /> 10s</Button>
        <Button type="button" size="icon-sm" variant="outline" aria-label={muted ? "Unmute recording" : "Mute recording"}
          onClick={() => { setMuted(!muted); }}>
          {muted ? <VolumeX weight="duotone" aria-hidden="true" /> : <Volume2 weight="duotone" aria-hidden="true" />}
        </Button>
        <Select value={speed} onValueChange={(value) => {
          setSpeed(value);
        }}>
          <SelectTrigger aria-label="Playback speed" size="sm"><SelectValue /></SelectTrigger>
          <SelectContent><SelectGroup>{speeds.map((value) => <SelectItem key={value} value={value}>{value}×</SelectItem>)}</SelectGroup></SelectContent>
        </Select>
        {loading && <span aria-live="polite" className="text-xs text-muted-foreground">Loading audio…</span>}
        {actions}
      </div>
      {error && <Alert variant="destructive" role="alert">
        <AlertDescription>Recording could not load. Press Play to retry.</AlertDescription>
      </Alert>}
    </div>
  );
}
