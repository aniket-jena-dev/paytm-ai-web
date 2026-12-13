import { ShieldCheckIcon } from "@phosphor-icons/react/dist/ssr/ShieldCheck";
import { UsersThreeIcon } from "@phosphor-icons/react/dist/ssr/UsersThree";
import { LockKeyIcon } from "@phosphor-icons/react/dist/ssr/LockKey";
import { UserSoundIcon } from "@phosphor-icons/react/dist/ssr/UserSound";
import { PlusIcon } from "@phosphor-icons/react/dist/ssr/Plus";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import SpotlightCard from "./bits/SpotlightCard";

export function Providers() {
  return <div className="pai-wrap pai-providers">
    <p>Voice and language providers</p>
    <div>
      <span>
        <svg aria-hidden viewBox="0 0 32 32"><path d="M16 0Q17.6 14.4 32 16Q17.6 17.6 16 32Q14.4 17.6 0 16Q14.4 14.4 16 0" /></svg>
        Gemini
      </span>
      <span>
        <svg aria-hidden viewBox="0 0 32 32"><path fillRule="evenodd" d="M2 2h14a14 14 0 0 1 0 28H2l13-13h6l-9 9h4a10 10 0 0 0 0-20H6v6h10l-4 4H2z"/></svg>
        Deepgram
      </span>
      <span>
        <svg aria-hidden viewBox="0 0 32 32">{Array.from({length:9}, (_, i) =>
          <circle key={i} cx={5+i%3*11} cy={5+Math.floor(i/3)*11} r={i===4?5:3.6} />)}</svg>
        Cartesia
      </span>
      <span>
        <svg aria-hidden viewBox="0 0 40 32"><path fill="none" stroke="currentColor" strokeWidth="5.8" d="M13 27h16a8 8 0 0 0 1.3-15.9 11.3 11.3 0 0 0-21-1.5M23 19a10 10 0 1 0-10 8" /></svg>
        Google Cloud
      </span>
    </div>
  </div>;
}

const cases = [
  ["Mutual funds", "What’s the difference between a SIP and a lump sum?", "Rehearse how an agent explains payment frequency, handles a question about risk and leaves fund selection to a qualified adviser."],
  ["Digital gold and silver", "Where can I see the price before I buy?", "Test whether the agent can explain where to check a quote in the app without predicting prices or placing an order."],
  ["Demat onboarding", "I’m stuck at verification. Can someone help?", "Practise recognising an account issue. Give a teammate the context to follow up without asking the caller for an OTP."],
] as const;

export function UseCases() {
  return <section className="pai-wrap pai-use" id="use-cases" tabIndex={-1} aria-labelledby="use-title">
    <h2 id="use-title">What your customers ask.</h2>
    <div>{cases.map(([title, question, answer], index) => <SpotlightCard key={title} className="pai-use-case" spotlightColor={["#7fc8f8","#ffe45e","#ff6392"][index]}>
      <div aria-hidden className="pai-object">
        {index === 0 && <div className="pai-bars">{[26,51,38,78,100].map(level => <i key={level} style={{height:level+"%"}} />)}</div>}
        {index === 1 && <div className="pai-coins"><i/><i/><i>₹</i></div>}
        {index === 2 && <div className="pai-pass"><UserSoundIcon weight="fill"/><i/><i/><i/></div>}
      </div>
      <h3>{title}</h3>
      <blockquote>“{question}”</blockquote><p>{answer}</p>
    </SpotlightCard>)}</div>
  </section>;
}

const controls = [
  [UsersThreeIcon, "Workspace roles", "Owners and admins manage agent settings. Owners choose whether members can review recordings and transcripts. Viewers can’t open either."],
  [LockKeyIcon, "Private recordings", "Choose whether to record each test. Keep recordings in the workspace or share a one-hour audio link with a reviewer. Anyone with the link can listen until it expires."],
  [ShieldCheckIcon, "Contact preferences", "Record Do Not Call requests against a lead. Check exclusions before a campaign dry run, including blocked numbers and missing contact details."],
] as const;

export function Security() {
  return <section id="security" tabIndex={-1} className="pai-security" aria-labelledby="security-title">
    <div className="pai-wrap">
      <div><h2 id="security-title">You decide who can listen.</h2>
        <p>Keep call reviews, agent changes and customer preferences under your team’s control.</p>
      </div>
      <ul>{controls.map(([Icon,title,copy]) => <li key={title}>
        <Icon aria-hidden weight="duotone"/><div><h3>{title}</h3><p>{copy}</p></div>
      </li>)}</ul>
    </div>
  </section>;
}

const questions = [
  ["Which languages can I try?", "The sample switches between English and conversational Hindi mixed with English. In the workspace, available languages depend on the agent and its speech providers."],
  ["Does the demo use my microphone?", "No. The public demo plays a prerecorded synthetic conversation. Workspace owners and admins can test an agent live in the browser with microphone permission."],
  ["Who can access recordings?", "Workspace permissions control access to call recordings and transcripts. Audio is stored privately when recording is enabled. Share links give access to anyone with the link until it expires."],
  ["How do I import contacts?", "Upload a CSV or Excel workbook with name and phone_number columns. Review the matches and issues before confirming the import. Extra fields can be kept as lead metadata."],
  ["What services can I use?", "PAI connects to a Pipecat voice service. Your configured providers determine the available models and voices, including Gemini, Deepgram, Google Cloud and Cartesia."],
  ["Can a campaign call my contacts today?", "You can prepare and simulate campaigns. Live outbound telephony remains disabled. A browser test never places a phone call."],
];

export function Questions() {
  return <section className="pai-wrap pai-faq" id="faq" tabIndex={-1}>
    <h2>Common questions</h2>
    <div>{questions.map(([title,body]) => <Collapsible key={title}>
      <h3><CollapsibleTrigger>{title}<PlusIcon aria-hidden /></CollapsibleTrigger></h3>
      <CollapsibleContent><p>{body}</p></CollapsibleContent>
    </Collapsible>)}</div>
  </section>;
}
