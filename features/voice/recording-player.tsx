"use client";

import { useRef, useState } from "react";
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

const speeds = ["0.75", "1", "1.25", "1.5", "2"];

function timestamp(seconds: number) {
  const total = Math.floor(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function RecordingPlayer({ src }: { src: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState("1");
  const [error, setError] = useState(false);

  function seek(value: number) {
    const player = audio.current;
    if (player && duration) {
      player.currentTime = Math.max(0, Math.min(value, duration));
      setPosition(player.currentTime);
    }
  }

  async function togglePlayback() {
    const player = audio.current;
    if (!player) return;
    if (!player.paused) {
      player.pause();
      return;
    }
    if (error) player.load();
    setError(false);
    setLoading(true);
    try {
      await player.play();
    } catch {
      setError(true);
      setLoading(false);
    }
  }

  return (
    <div className="grid gap-3">
      <audio ref={audio} src={src} preload="metadata"
        onDurationChange={(event) => setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0)}
        onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)}
        onPlaying={() => { setPlaying(true); setLoading(false); }}
        onWaiting={() => setLoading(true)}
        onCanPlay={() => setLoading(false)}
        onPause={() => { setPlaying(false); setLoading(false); }}
        onError={() => { setError(true); setLoading(false); setPlaying(false); }} />
      <div className="flex items-center gap-3">
        <Button type="button" size="icon" onClick={togglePlayback} aria-label={playing ? "Pause recording" : "Play recording"}
          disabled={loading && !playing}>
          {loading ? <Spinner /> : playing ? <Pause weight="duotone" aria-hidden="true" /> : <Play weight="duotone" aria-hidden="true" />}
        </Button>
        <input type="range" aria-label="Recording position"
          aria-valuetext={`${timestamp(position)} of ${timestamp(duration)}`}
          min={0} max={duration || 1} step={0.1} value={position} disabled={!duration || error}
          onChange={(event) => seek(event.target.valueAsNumber)}
          className="min-w-0 flex-1 accent-primary disabled:opacity-50" />
        <output className="shrink-0 text-xs tabular-nums text-muted-foreground">{timestamp(position)} / {duration ? timestamp(duration) : "—"}</output>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="icon-sm" variant="outline" disabled={!duration || error}
          aria-label="Back 10 seconds" onClick={() => seek(position - 10)}><RotateCcw weight="duotone" aria-hidden="true" /></Button>
        <Button type="button" size="icon-sm" variant="outline" disabled={!duration || error}
          aria-label="Forward 10 seconds" onClick={() => seek(position + 10)}><RotateCw weight="duotone" aria-hidden="true" /></Button>
        <Button type="button" size="icon-sm" variant="outline" aria-label={muted ? "Unmute recording" : "Mute recording"}
          onClick={() => { if (audio.current) { audio.current.muted = !audio.current.muted; setMuted(audio.current.muted); } }}>
          {muted ? <VolumeX weight="duotone" aria-hidden="true" /> : <Volume2 weight="duotone" aria-hidden="true" />}
        </Button>
        <Select value={speed} onValueChange={(value) => {
          if (audio.current) audio.current.playbackRate = Number(value);
          setSpeed(value);
        }}>
          <SelectTrigger aria-label="Playback speed" size="sm"><SelectValue /></SelectTrigger>
          <SelectContent><SelectGroup>{speeds.map((value) => <SelectItem key={value} value={value}>{value}×</SelectItem>)}</SelectGroup></SelectContent>
        </Select>
        {loading && <span aria-live="polite" className="text-xs text-muted-foreground">Loading audio…</span>}
      </div>
      {error && <Alert variant="destructive" role="alert">
        <AlertDescription>Recording could not load. Press Play to retry.</AlertDescription>
      </Alert>}
    </div>
  );
}
