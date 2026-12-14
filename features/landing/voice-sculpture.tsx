"use client";

import { useEffect, useRef, type RefObject } from "react";
import { duration, wave } from "./sample.json";
import { Waves } from "./bits/effects";
import { createInstrument, levels } from "./instrument";
import "./voice-sculpture.css";

export function VoiceSculpture({ audio }: { audio?: RefObject<HTMLAudioElement | null> }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const surface = canvas.current;
    const media = audio?.current;
    if (!surface || !("IntersectionObserver" in window) || !("ResizeObserver" in window)) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let instrument: ReturnType<typeof createInstrument> | undefined;

    let visible = false;
    let frame = 0;
    let prev = 0;
    let x = 0, y = 0, aimX = 0, aimY = 0;
    let lift = 0, targetLift = 0;
    let started = performance.now();
    let active = 0;

    function draw(now: number) {
      frame = 0;
      if (!instrument || !surface || !visible || document.hidden) return;
      const motion = !reduced.matches;
      const playing = motion && media?.paused === false;
      const elapsed = (now - started) / 1000;
      const delta = Math.min(64, now - prev);
      if (delta < 1000 / 45 && motion) {
        frame = requestAnimationFrame(draw);
        return;
      }
      prev = now;
      const ease = 1 - Math.exp(-delta / 110);
      x += (aimX - x) * ease;
      y += (aimY - y) * ease;
      lift += (targetLift - lift) * ease;
      active += ((playing ? 1 : 0) - active) * ease;

      // Use the same sampled envelope as the seek control. Playback never
      // depends on WebGL, an AudioContext or microphone permission.
      const time = media?.currentTime ?? 0;
      const cursor = (time / duration) * (wave.length - 1);
      const level = wave[Math.floor(cursor)] ?? 0;
      const power = (level + ((wave[Math.ceil(cursor)] ?? level) - level) * (cursor % 1)) / 100;
      const drift = Math.max(0, 1 - elapsed / 4.5);
      instrument.render(
        motion ? x + Math.sin(elapsed * 2) * drift * 0.6 : 0,
        motion ? y + lift : 0,
        motion ? active * power : 0,
        time
      );
      surface.dataset.ready = "true";
      if (motion && (playing || drift > 0 || active > 0.005 ||
        Math.abs(aimX - x) + Math.abs(aimY - y) + Math.abs(lift - targetLift) > 0.003)) wake();
    }

    function wake() {
      if (visible && !document.hidden && !frame) frame = requestAnimationFrame(draw);
    }
    function scroll() {
      if (!visible || !surface || reduced.matches) return;
      targetLift = Math.max(0, Math.min(1, -surface.getBoundingClientRect().top / surface.clientHeight));
      wake();
    }
    function point(event: PointerEvent) {
      if (event.pointerType !== "mouse" || reduced.matches || !surface) return;
      const rect = surface.getBoundingClientRect();
      aimX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      aimY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
      wake();
    }
    function reset() { aimX = aimY = 0; wake(); }
    function lost(event: Event) {
      event.preventDefault();
      surface?.removeAttribute("data-ready");
      instrument = null;
    }
    function restored() {
      if (!surface) return;
      instrument = createInstrument(surface);
      started = performance.now();
      wake();
    }
    const resize = new ResizeObserver(wake);
    resize.observe(surface);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && instrument === undefined) {
        instrument = createInstrument(surface);
        started = performance.now();
      }
      if (visible) { scroll(); wake(); }
    });
    observer.observe(surface);
    media?.addEventListener("play", wake);
    surface.addEventListener("pointermove", point);
    surface.addEventListener("pointerleave", reset);
    surface.addEventListener("webglcontextlost", lost);
    surface.addEventListener("webglcontextrestored", restored);
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("scroll", scroll, { passive: true });
    reduced.addEventListener("change", reset);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      resize.disconnect();
      media?.removeEventListener("play", wake);
      surface.removeEventListener("pointermove", point);
      surface.removeEventListener("pointerleave", reset);
      surface.removeEventListener("webglcontextlost", lost);
      surface.removeEventListener("webglcontextrestored", restored);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("scroll", scroll);
      reduced.removeEventListener("change", reset);
      instrument?.dispose();
    };
  }, [audio]);

  return <div className="pai-art" aria-hidden>
    <Waves />
    <canvas ref={canvas} />
    <div className="pai-fins">
      {levels.map((height, i) => <i key={i} style={{ height: height * 85 + "%", color: "hsl(" + (347 - i * 12) + " 91% 70%)" }} />)}
    </div>
  </div>;
}
