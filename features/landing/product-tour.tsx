"use client";

import { lazy, Suspense, useState } from "react";
import { ArrowLeftIcon } from "@phosphor-icons/react/dist/ssr/ArrowLeft";
import { ArrowRightIcon } from "@phosphor-icons/react/dist/ssr/ArrowRight";
import { AddressBookIcon } from "@phosphor-icons/react/dist/ssr/AddressBook";
import { RobotIcon } from "@phosphor-icons/react/dist/ssr/Robot";
import { MegaphoneIcon } from "@phosphor-icons/react/dist/ssr/Megaphone";
import { PhoneCallIcon } from "@phosphor-icons/react/dist/ssr/PhoneCall";
import { ClockCounterClockwiseIcon } from "@phosphor-icons/react/dist/ssr/ClockCounterClockwise";
import { Button } from "@/components/ui/button";
import { duration, turns } from "./sample.json";

const CountUp = lazy(() => import("@/components/CountUp"));

const steps = [
  { name:"Import leads", icon:AddressBookIcon, title:"Start with a clean contact list.",
    copy:"Map names and phone numbers, then check the preview before importing. A contact upload never grants permission to call.",
    screen:"Import preview", label:"contacts in sample.csv",
    rows:[["Asha Rao","09876 540 012","Normalized to +91 98765 40012"],["Asha Rao","+91 98765 40012","Duplicate · skip"],["Kabir Roy","9812","Check phone number"]] },
  { name:"Set up an agent", icon:RobotIcon, title:"Give Meera a brief.",
    copy:"Choose a voice and languages. Test the draft in a browser before publishing a version for your team.",
    screen:"Meera · Draft", label:"languages",
    rows:[["Languages","English, Hindi","Follow the caller’s lead"],["Voice","Kore","Google Cloud"],["Prompt","Explain SIPs in everyday language.","Never promise returns."]] },
  { name:"Prepare a campaign", icon:MegaphoneIcon, title:"See who qualifies for a call.",
    copy:"Pair a published agent with an audience and check exclusions. This preview simulates a campaign without dialing anyone.",
    screen:"SIP enquiries · Simulation", label:"eligible contact",
    rows:[["Asha Rao","Voice consent recorded","Eligible"],["Nisha Shah","Do not call","Excluded"],["Tara Joshi","No voice consent","Excluded"]] },
  { name:"Review calls", icon:PhoneCallIcon, title:"Hear where the conversation turns.",
    copy:"Review recordings alongside timed transcripts. Here the caller interrupts Meera to ask about risk in English.",
    screen:"Call review · Meera", label:"seconds",
    rows:turns.slice(-3).map(turn => [turn.speaker,"0:" + Math.floor(turn.at),turn.text]) },
  { name:"Follow up", icon:ClockCounterClockwiseIcon, title:"Keep context for the next person.",
    copy:"See each lead’s history in one place. Leave a note so a teammate can pick up the next question.",
    screen:"Asha Rao · Lead history", label:"events",
    rows:[["10:18","Note added","Asked for a follow-up about risk."],["10:16","Call reviewed","SIP basics discussed"],["09:40","Lead imported","sample.csv"]] }
];
const counts = [3, 2, 1, Math.floor(duration), 3];

// React Bits Stepper and Stack, adapted to a controlled, non-draggable preview.
// The same buttons select a step and update the accessible reading order.
export function ProductTour() {
  const [index, select] = useState(0);
  const step = steps[index];
  return <section className="pai-tour" id="how-it-works" tabIndex={-1} aria-labelledby="tour-title">
    <div className="pai-wrap">
      <div className="pai-section-label">How it works</div>
      <h2 id="tour-title">From first enquiry to follow-up.</h2>
      <div className="pai-steps">
        {steps.map(({name,icon:Icon}, i) => <Button key={name} variant="ghost"
          aria-current={i===index ? "step" : undefined} onClick={() => select(i)}>
          <Icon aria-hidden weight={i===index ? "fill" : "regular"} />{name}
        </Button>)}
      </div>
      <div className="pai-tour-body">
        <div className="pai-explain">
          <div aria-live="polite" aria-atomic="true">
            <span>0{index+1} / 05</span>
            <h3>{step.title}</h3>
            <p>{step.copy}</p>
          </div>
          <div className="pai-buttons">
            <Button variant="outline" size="icon-lg" aria-label="Previous step" disabled={!index} onClick={() => select(index-1)}><ArrowLeftIcon /></Button>
            <Button variant="outline" onClick={() => select((index+1)%steps.length)}>{index===steps.length-1 ? "Start over" : "Next step"}<ArrowRightIcon aria-hidden /></Button>
          </div>
        </div>
        <div className="pai-stack">
          <div className="pai-preview">
            <div><step.icon aria-hidden className="size-5" />{step.screen}<small>Sample data</small></div>
            <strong>
              <span aria-hidden>
                {index === 0 ? counts[0] :
                  <Suspense fallback={counts[index]}><CountUp value={counts[index]} /></Suspense>}
              </span>
              <span className="sr-only">{counts[index]}</span> {step.label}
            </strong>
            <ol key={step.name} data-transcript={index === 3}>{step.rows.map(([name,detail,status],i) =>
              <li key={i}><b>{name}</b><span>{detail}</span><span>{status}</span></li>)}</ol>
          </div>
        </div>
      </div>
    </div>
  </section>;
}
