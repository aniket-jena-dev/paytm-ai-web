"use client";

// Focused adaptations of the React Bits TS-TW registry. Motion is driven by
// the media clock and user selection, with CSS handling static first paint.
import { useId, type ReactNode } from "react";

export function BlurText({ lines }: { lines: ReactNode[] }) {
  return lines.map((line, index) => <span key={index} className="pai-blur-text" style={{ animationDelay: index * 70 + "ms" }}>{line}</span>);
}

export function RotatingText({ text }: { text: string }) {
  return <span className="pai-rotator"><span key={text}>{text}</span></span>;
}

export function ShinyText({ children }: { children: ReactNode }) {
  return <span className="pai-shiny">{children}</span>;
}

export function AnimatedList({ children }: { children: ReactNode }) {
  return <ol className="pai-transcript">{children}</ol>;
}

export function TranscriptItem({ children, active, index }: { children: ReactNode; active: boolean; index: number }) {
  return <li aria-current={active} style={{animationDelay:index * 45 + "ms"}}>
    {children}
  </li>;
}

// Layered Waves paths share a single transform instead of repainting a canvas.
export function Waves() {
  const ribbon = useId();
  return <svg viewBox="0 0 920 380" aria-hidden className="pai-waves" fill="none">
    <defs><linearGradient id={ribbon}><stop stopColor="#ff91bd" stopOpacity="0"/><stop offset=".21" stopColor="#ff74af"/><stop offset=".65" stopColor="#dd7cff"/><stop offset=".87" stopColor="#71bdfe"/><stop offset="1" stopColor="#80d0ff" stopOpacity="0"/></linearGradient></defs>
    <g stroke={"url(#" + ribbon + ")"} opacity=".46" strokeWidth=".85">
      {Array.from({length: 30}, (_, i) => <path key={i} d={[
        "M0",190+i,"C120",90+i*6,200,310-i*7,310,175-i*3,
        "S530",260+i*4,630,171+i*3,"S790",80+i*7,920,192-i
      ].join(" ")} />)}
    </g>
  </svg>;
}
