"use client";

// Focused adaptations of the React Bits TS-TW registry. Motion is driven by
// the media clock and user selection, with CSS handling static first paint.
import type { ReactNode } from "react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";

export function BlurText({ lines }: { lines: ReactNode[] }) {
  return lines.map((line, index) => <span key={index} className="pai-blur-text" style={{ animationDelay: index * 70 + "ms" }}>{line}</span>);
}

export function RotatingText({ text }: { text: string }) {
  return <span className="pai-rotator">
    <MotionConfig reducedMotion="user">
      <AnimatePresence initial={false} mode="wait">
        <motion.span key={text} initial={{y:"100%",opacity:0}} animate={{y:0,opacity:1}}
          exit={{y:"-120%",opacity:0}} transition={{type:"spring",damping:25,stiffness:300}}>
          {text}
        </motion.span>
      </AnimatePresence>
    </MotionConfig>
  </span>;
}

export function ShinyText({ children }: { children: ReactNode }) {
  return <span className="pai-shiny">{children}</span>;
}

export function AnimatedList({ children }: { children: ReactNode }) {
  return <motion.ol className="pai-transcript" initial="hidden" animate="visible"
    variants={{visible:{transition:{staggerChildren:.045}}}}>{children}</motion.ol>;
}

export function TranscriptItem({ children, active }: { children: ReactNode; active: boolean }) {
  return <motion.li aria-current={active} variants={{hidden:{opacity:0},visible:{opacity:1}}}>
    {children}
  </motion.li>;
}

// Layered Waves paths share a single transform instead of repainting a canvas.
export function Waves() {
  return <svg viewBox="0 0 920 380" aria-hidden className="pai-waves" fill="none">
    <defs><linearGradient id="ribbon"><stop stopColor="#ff91bd" stopOpacity="0"/><stop offset=".21" stopColor="#ff74af"/><stop offset=".65" stopColor="#dd7cff"/><stop offset=".87" stopColor="#71bdfe"/><stop offset="1" stopColor="#80d0ff" stopOpacity="0"/></linearGradient></defs>
    <g stroke="url(#ribbon)" opacity=".46" strokeWidth=".85">
      {Array.from({length: 30}, (_, i) => <path key={i} d={[
        "M0",190+i,"C120",90+i*6,200,310-i*7,310,175-i*3,
        "S530",260+i*4,630,171+i*3,"S790",80+i*7,920,192-i
      ].join(" ")} />)}
    </g>
  </svg>;
}
