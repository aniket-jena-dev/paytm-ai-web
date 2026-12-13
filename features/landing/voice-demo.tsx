"use client";

import dynamic from "next/dynamic";
import { useReducedMotion } from "motion/react";
import { useRef, useState } from "react";
import { ArrowRightIcon } from "@phosphor-icons/react/dist/ssr/ArrowRight";
import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react/dist/ssr/ArrowCounterClockwise";
import { CaretDownIcon } from "@phosphor-icons/react/dist/ssr/CaretDown";
import { PlayIcon } from "@phosphor-icons/react/dist/ssr/Play";
import { PauseIcon } from "@phosphor-icons/react/dist/ssr/Pause";
import { WaveformIcon } from "@phosphor-icons/react/dist/ssr/Waveform";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { AnimatedList, BlurText, RotatingText, ShinyText, TranscriptItem, Waves } from "./bits/effects";
import GradualBlur from "./bits/GradualBlur";
import { duration, wave, turns } from "./sample.json";

const Orb = dynamic(() => import("./bits/Orb"), { ssr: false });
const clock = (seconds: number) => "0:" + String(Math.floor(seconds)).padStart(2, "0");

function Meera({ playing }: { playing: boolean }) {
  const [hover, setHover] = useState(false);
  const reduced = useReducedMotion();
  return <div className="pai-art" data-playing={playing} aria-hidden
    onPointerEnter={event => setHover(event.pointerType === "mouse")} onPointerLeave={() => setHover(false)}>
    <Waves />
    <div className="pai-sphere">
      <div className="pai-silk" />
      {!reduced && (hover || playing) &&
        <Orb colors={["#ff498a", "#9c7aff", "#e73274"]} intro={false} speed={playing ? 1.2 : .36}
          size={.99} wobble={1.65} bleed={2.4} dpr={1.25} glow={1.35} hoverIntensity={.35} clickPulse={false} />}
      <div className="pai-signal">{[14,30,51,31,71,46,23,40,16].map((h,i) =>
        <i key={i} style={{height:h+"%", animationDelay: -i*.17+"s"}} />)}</div>
    </div>
  </div>;
}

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
      <div className="pai-eyebrow"><WaveformIcon weight="bold" className="size-5" aria-hidden /><ShinyText>AI voice agents for finance</ShinyText></div>
      <h1 id="headline"><BlurText lines={["Financial ", "conversations that ", <>speak <em>your language.</em></>]} /></h1>
      <p>PAI helps teams turn customer questions into meaningful conversations, from the first enquiry to onboarding.</p>
      <div className="pai-buttons">
        <Button className="pai-cta" onClick={() => {
          toggle();
          if (!playing && window.matchMedia("(max-width: 800px)").matches) document.getElementById("voice-demo")?.scrollIntoView({block:"start"});
        }}><Icon weight="fill" aria-hidden />{action} Meera’s demo</Button>
        <Button className="pai-cta" asChild variant="outline"><a href="#how-it-works">Explore the platform <ArrowRightIcon aria-hidden weight="bold" /></a></Button>
      </div>
    </div>
    <div className="pai-demo" id="voice-demo" role="region" aria-label="Meera voice demo" tabIndex={-1}>
      <Meera playing={playing} />
      <Collapsible className="pai-player" open={expanded} onOpenChange={setExpanded}>
        <audio ref={audio} src="/meera-demo.mp3" preload="none" onPlay={() => setPlaying(true)}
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
          <span>Synthetic sample</span>
          <CollapsibleTrigger asChild><Button variant="ghost" size="sm">Transcript <CaretDownIcon aria-hidden /></Button></CollapsibleTrigger>
        </div>
        <CollapsibleContent>
          <AnimatedList>{turns.map((turn,i) =>
            <TranscriptItem key={turn.at} active={i===current && !ended}>
              <button onClick={() => seek(turn.at)}><b>{clock(turn.at)} · {turn.speaker}</b><span lang={turn.lang}>{turn.text}</span></button>
            </TranscriptItem>
          )}</AnimatedList>
        </CollapsibleContent>
        <GradualBlur height={12} layers={3} strength={.5} zIndex={1} />
      </Collapsible>
    </div>
  </section>;
}
