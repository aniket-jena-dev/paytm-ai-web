"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { PlayIcon } from "@phosphor-icons/react/dist/ssr/Play";
import { Button } from "@/components/ui/button";
import { turns } from "./sample.json";

const Orb = dynamic(() => import("./bits/Orb"), { ssr: false });
const chapters = [
  { title: "Start with a plain answer", detail: "Meera explains a SIP without assuming the caller knows investment terms." },
  { title: "Switch to Hinglish", detail: "The caller asks for a simpler explanation in Hindi. Meera keeps the same topic and changes language." },
  { title: "Handle an interruption", detail: "The caller switches back to English mid-answer. Meera stops and addresses the question about risk." },
];
const colors = ["#ff739c", "#9886ff", "#7fc8f8"];

export function Conversation() {
  const section = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const [showOrb, setShowOrb] = useState(false);

  useEffect(() => {
    const root = section.current;
    if (!root || !("IntersectionObserver" in window)) return;
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    const update = () => setShowOrb(visible && !preference.matches);
    const stage = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    }, { rootMargin: "160px" });
    stage.observe(root);
    const scenes = Array.from(root.querySelectorAll(".pai-chapter"));
    const observer = new IntersectionObserver(entries => {
      const scene = entries.find(entry => entry.isIntersecting);
      if (scene) setActive(scenes.indexOf(scene.target));
    }, { rootMargin: "-40% 0px -40% 0px" });
    scenes.forEach(scene => observer.observe(scene));
    preference.addEventListener("change", update);
    return () => {
      preference.removeEventListener("change", update);
      observer.disconnect();
      stage.disconnect();
    };
  }, []);

  return <section className="pai-conversation" id="product" tabIndex={-1} ref={section} aria-labelledby="conversation-title">
    <div className="pai-wrap">
      <div className="pai-listener">
        <h2 id="conversation-title">One conversation.<br />Two languages.</h2>
        <div className="pai-orbit" aria-hidden style={{color: colors[active]}}>
          {showOrb && <Orb colors={[colors[active], "#9488ff", "#fa4984"]} intro={false} speed={.52}
            size={.88} wobble={1.2} bleed={1.6} dpr={1.2} clickPulse={false} />}
        </div>
      </div>
      <ol>{chapters.map(({title, detail}, index) => {
        const caller = turns[index * 2], meera = turns[index * 2 + 1];
        const time = "0:" + String(Math.floor(caller.at)).padStart(2, "0");
        return <li className="pai-chapter" key={title} data-current={active === index}>
          <h3>{title}</h3>
          <p>{detail}</p>
          <div className="pai-exchange">
            <blockquote lang={caller.lang}><b>Caller</b>{caller.text}</blockquote>
            <blockquote lang={meera.lang}><b>Meera</b>{meera.text}</blockquote>
          </div>
          <Button asChild variant="ghost" size="sm">
            <a href="#voice-demo" onClick={event => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              const player = document.getElementById("meera-sample");
              if (player instanceof HTMLAudioElement) {
                player.currentTime = caller.at;
                void player.play().catch(() => { /* The player stays available for manual playback. */ });
              }
            }}><PlayIcon aria-hidden weight="fill" />Listen from {time}</a>
          </Button>
        </li>;
      })}</ol>
    </div>
  </section>;
}
