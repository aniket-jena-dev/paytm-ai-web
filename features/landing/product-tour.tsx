"use client";

import { useState } from "react";
import { AddressBookIcon } from "@phosphor-icons/react/dist/ssr/AddressBook";
import { CaretDownIcon } from "@phosphor-icons/react/dist/ssr/CaretDown";
import { CaretRightIcon } from "@phosphor-icons/react/dist/ssr/CaretRight";
import { ClockCounterClockwiseIcon } from "@phosphor-icons/react/dist/ssr/ClockCounterClockwise";
import { MegaphoneIcon } from "@phosphor-icons/react/dist/ssr/Megaphone";
import { NotePencilIcon } from "@phosphor-icons/react/dist/ssr/NotePencil";
import { PhoneCallIcon } from "@phosphor-icons/react/dist/ssr/PhoneCall";
import { RobotIcon } from "@phosphor-icons/react/dist/ssr/Robot";
import { WaveformIcon } from "@phosphor-icons/react/dist/ssr/Waveform";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { duration, turns, wave } from "./sample.json";
import "./product-tour.css";

const imported = [
  ["Asha Rao", "+91 ••••• 40012", "Ready"],
  ["Kabir Roy", "9812", "Review"],
  ["Nisha Shah", "+91 ••••• 10225", "Ready"],
  ["Asha Rao", "+91 ••••• 40012", "Duplicate"],
  ["Adil Das", "+91 ••••• 82405", "Ready"],
];

const audience = [
  ["Asha Rao", "Valid phone", "Eligible"],
  ["Nisha Shah", "Do not call", "Excluded"],
  ["Adil Das", "Valid phone", "Eligible"],
  ["Tara Joshi", "Missing phone", "Excluded"],
];

function ContactPreview({ campaign = false }) {
  const rows = campaign ? audience : imported;
  return (
    <Table aria-label={campaign ? "Sample audience" : "Sample import"}>
      <TableHeader>
        <TableRow>
          <TableHead>Contact</TableHead>
          <TableHead>{campaign ? "Check" : "Phone number"}</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(([contact, detail, status]) => (
          <TableRow key={contact + status}>
            <TableCell>
              <div className="pai-tour-person">
                <Avatar aria-hidden>
                  <AvatarFallback>{contact.split(" ").map(word => word[0]).join("")}</AvatarFallback>
                </Avatar>
                <div>{contact}<small>{detail}</small></div>
              </div>
            </TableCell>
            <TableCell>{detail}</TableCell>
            <TableCell><Badge variant="secondary" data-result={status}>{status}</Badge></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function AgentPreview() {
  return (
    <dl className="pai-tour-settings">
      <div><dt>Languages</dt><dd>English and Hinglish</dd></div>
      <div><dt>Voice</dt><dd>Kore · Google Cloud</dd></div>
      <div><dt>Speech recognition</dt><dd>Nova-3 · Deepgram</dd></div>
      <div><dt>Prompt excerpt</dt><dd>Explain SIPs in everyday language. If the caller switches to Hindi, follow their lead. Never promise returns.</dd></div>
    </dl>
  );
}

function CallPreview() {
  const interruption = turns.at(-2);
  return (
    <>
      <div className="pai-tour-wave" aria-hidden>
        {wave.map((height, i) => (
          <i key={i} style={{height: height + "%"}} data-played={i / wave.length < (interruption?.at ?? 0) / duration} />
        ))}
      </div>
      <ol className="pai-tour-script">
        {turns.slice(-3).map(turn => (
          <li key={turn.at} aria-current={turn === interruption ? "time" : undefined}>
            <time>0:{Math.floor(turn.at)}</time>
            <div><b>{turn.speaker}</b><p lang={turn.lang}>{turn.text}</p></div>
          </li>
        ))}
      </ol>
    </>
  );
}

const history = [
  { time: "10:18", icon: NotePencilIcon, title: "Note added", text: "Asha asked how market risk affects her SIP. Follow up in English." },
  { time: "10:16", icon: PhoneCallIcon, title: "Call reviewed", text: "Meera · English and Hinglish" },
  { time: "09:40", icon: AddressBookIcon, title: "Contact imported", text: "SIP enquiries.xlsx" },
];

function LeadPreview() {
  return (
    <ol className="pai-tour-history">
      {history.map(({ time, icon: Icon, title, text }) => (
        <li key={title}>
          <Icon weight="duotone" aria-hidden />
          <div><b>{title}</b><p>{text}</p></div>
          <time>{time}</time>
        </li>
      ))}
    </ol>
  );
}

const steps = [
  {
    name: "Import leads", icon: AddressBookIcon,
    copy: "Map columns from CSV or Excel, catch duplicates and review incomplete numbers before you import.",
    area: "Leads", title: "Import preview", detail: "SIP enquiries.xlsx · 5 contacts", preview: <ContactPreview />,
  },
  {
    name: "Set up an agent", icon: RobotIcon,
    copy: "Upload a brief, choose a voice and test your saved draft in the browser before publishing a version.",
    area: "AI Agents", title: "Meera", detail: "Draft · Mutual fund enquiries", preview: <AgentPreview />,
  },
  {
    name: "Prepare a campaign", icon: MegaphoneIcon,
    copy: "Pair a published agent with an audience. Run a simulation to see who gets excluded and why, without dialing anyone.",
    area: "Campaigns", title: "Audience preview", detail: "SIP enquiries · Dry run · 2 of 4 eligible", preview: <ContactPreview campaign />,
  },
  {
    name: "Review calls", icon: PhoneCallIcon,
    copy: "Follow a recording with a timed transcript. See where the caller interrupts Meera and switches back to English.",
    area: "Calls", title: "Call review", detail: `Meera · ${Math.floor(duration)} seconds`, preview: <CallPreview />,
  },
  {
    name: "Follow up", icon: ClockCounterClockwiseIcon,
    copy: "Leave a note alongside the lead’s history so the next teammate knows what to ask and which language to use.",
    area: "Leads", title: "Asha Rao", detail: "Lead activity · Mutual funds", preview: <LeadPreview />,
  },
];

// React Bits Stepper and Stack adapted for a controlled, keyboard-accessible tour.
export function ProductTour() {
  const [index, select] = useState(0);
  const step = steps[index];
  return (
    <section className="pai-tour" id="how-it-works" tabIndex={-1} aria-labelledby="tour-title">
      <div className="pai-wrap">
        <div>
          <h2 id="tour-title">From enquiry to follow-up.</h2>
          <div className="pai-tour-steps">
            {steps.map(({ name, copy, icon: Icon }, i) => (
              <Collapsible key={name} open={index === i} onOpenChange={open => { if (open) select(i); }}>
                <h3>
                  <CollapsibleTrigger asChild>
                    <Button variant="ghost" aria-disabled={index === i} aria-details="tour-preview">
                      <Icon aria-hidden weight="duotone" data-icon="inline-start" />
                      {name}
                      <CaretDownIcon aria-hidden data-icon="inline-end" />
                    </Button>
                  </CollapsibleTrigger>
                </h3>
                <CollapsibleContent><p>{copy}</p></CollapsibleContent>
                {i !== index && <noscript><p>{copy}</p></noscript>}
              </Collapsible>
            ))}
          </div>
        </div>
        <div className="pai-tour-stage" id="tour-preview" role="region" aria-label="Sample workspace">
          <span role="status" className="sr-only">{step.title}. {step.detail}</span>
          <div key={step.name} className="pai-tour-window">
            <div className="pai-tour-bar">
              <WaveformIcon weight="bold" aria-hidden />
              <b>PAI</b><CaretRightIcon aria-hidden />{step.area}
              <Badge variant="outline">Sample data</Badge>
            </div>
            <div className="pai-tour-screen">
              <div className="pai-tour-heading">
                <h3>{step.title}</h3>
                <p>{step.detail}</p>
              </div>
              {step.preview}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
