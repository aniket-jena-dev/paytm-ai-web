"use client";

import { VoiceSculpture } from "./voice-sculpture";
import { useEffect, useRef, useState } from "react";
import { ArrowRightIcon } from "@phosphor-icons/react/dist/ssr/ArrowRight";
import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react/dist/ssr/ArrowCounterClockwise";
import { CaretDownIcon } from "@phosphor-icons/react/dist/ssr/CaretDown";
import { PlayIcon } from "@phosphor-icons/react/dist/ssr/Play";
import { PauseIcon } from "@phosphor-icons/react/dist/ssr/Pause";
import { HeadphonesIcon } from "@phosphor-icons/react/dist/ssr/Headphones";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { AnimatedList, BlurText, RotatingText, ShinyText, TranscriptItem } from "./bits/effects";
import GradualBlur from "./bits/GradualBlur";
import { duration, wave, turns } from "./sample.json";

const clock = (seconds: number) => "0:" + String(Math.floor(seconds)).padStart(2, "0");

export function VoiceDemo() {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const ended = time >= duration;
  const current = turns.findLastIndex(turn => turn.at <= time);
  const line = turns[Math.max(0,current)];
  const Icon = playing ? PauseIcon : ended ? ArrowCounterClockwiseIcon : PlayIcon;
  const action = playing ? "Pause" : ended ? "Replay" : "Play";

  useEffect(() => {
    const element = audio.current;
    return () => element?.pause();
  }, []);

  function seek(seconds: number) {
    if (!audio.current) return;
    audio.current.currentTime = seconds;
    setTime(seconds);
  }

  function toggle() {
    const element = audio.current;
    if (!element) return;
    if (!element.paused) return element.pause();
    if (failed) element.load();
    setFailed(false);
    if (ended) seek(0);
    element.play().catch(error => {
      if (error.name !== "AbortError") setFailed(true);
    });
  }

  return <section className="pai-wrap pai-hero" aria-labelledby="headline">
    <div className="pai-copy">
      <div className="pai-eyebrow"><HeadphonesIcon weight="duotone" aria-hidden /><ShinyText>English &amp; Hinglish</ShinyText></div>
      <h1 id="headline"><BlurText lines={["Voice AI for ", "financial teams."]} /></h1>
      <p>Build voice agents that switch languages mid-call. Test them in your browser, review recordings and plan follow-ups with your team.</p>
      <div className="pai-buttons">
        <Button className="pai-cta" onClick={() => {
          toggle();
          if (!playing && window.matchMedia("(max-width: 800px)").matches) document.getElementById("voice-demo")?.scrollIntoView({block:"start"});
        }}><Icon weight="fill" aria-hidden />{action} voice demo</Button>
        <Button className="pai-cta" asChild variant="outline"><a href="#how-it-works">How it works <ArrowRightIcon aria-hidden weight="bold" /></a></Button>
      </div>
    </div>
    <div className="pai-demo" id="voice-demo" role="region" aria-label="Meera voice demo" tabIndex={-1}>
      <VoiceSculpture audio={audio} />
      <Collapsible className="pai-player" open={expanded} onOpenChange={setExpanded}>
        <audio ref={audio} id="meera-sample" src="/meera-demo.mp3" preload="none" onPlay={() => { setFailed(false); setPlaying(true); }}
          onPause={() => setPlaying(false)}
          onTimeUpdate={({currentTarget: media}) => setTime(media.ended ? duration : Math.min(duration,media.currentTime))}
          onEnded={() => { setTime(duration); setPlaying(false); }} onError={() => {setFailed(true); setPlaying(false);}} />
        <div className="pai-player-label">
          <strong>Meera</strong><span>AI voice agent</span>
          <RotatingText text={time && !ended ? (line.lang === "hi" ? "Hinglish" : "English") : "English + Hinglish"} />
        </div>
        <div className="pai-controls">
          <Button aria-label={action + " sample"} onClick={toggle} size="icon-lg"><Icon weight="fill" aria-hidden /></Button>
          <div className="pai-wave">
            <div aria-hidden>{wave.map((height,i) => <i key={i} style={{height:height+"%"}} data-active={i/wave.length < time/duration} />)}</div>
            <Slider aria-label="Seek demo" aria-valuetext={clock(time)} min={0} max={duration} step={.1} value={[time]} onValueChange={([value]) => seek(value)} />
          </div>
          <span>{clock(time)} / {clock(duration)}</span>
        </div>
        {failed ? <p role="alert">Audio unavailable. Try again or read the transcript.</p> :
          (playing || time > 0 && !ended) && !expanded && <p lang={line.lang}><strong>{line.speaker}</strong> {line.text}</p>}
        <div className="pai-player-foot">
          <span>Synthetic voice sample</span>
          <CollapsibleTrigger asChild><Button variant="ghost" size="sm">Transcript <CaretDownIcon aria-hidden /></Button></CollapsibleTrigger>
        </div>
        <CollapsibleContent>
          <AnimatedList>{turns.map((turn,i) =>
            <TranscriptItem key={turn.at} index={i} active={i===current && !ended}>
              <button onClick={() => seek(turn.at)}><b>{clock(turn.at)} · {turn.speaker}</b><span lang={turn.lang}>{turn.text}</span></button>
            </TranscriptItem>
          )}</AnimatedList>
        </CollapsibleContent>
        <GradualBlur height={12} layers={3} strength={.5} zIndex={1} />
      </Collapsible>
    </div>
  </section>;
}
