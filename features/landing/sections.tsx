import { ChatsCircleIcon } from "@phosphor-icons/react/dist/ssr/ChatsCircle";
import { ShieldCheckIcon } from "@phosphor-icons/react/dist/ssr/ShieldCheck";
import { UsersThreeIcon } from "@phosphor-icons/react/dist/ssr/UsersThree";
import { HeadsetIcon } from "@phosphor-icons/react/dist/ssr/Headset";
import { PlusIcon } from "@phosphor-icons/react/dist/ssr/Plus";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import SpotlightCard from "./bits/SpotlightCard";

const features = [
  [ChatsCircleIcon, "Switch languages", "Meera can follow a caller from English into casual Hinglish and back, even mid-question."],
  [ShieldCheckIcon, "Set clear boundaries", "Guide agents to explain financial concepts, avoid personal investment advice and never guarantee returns."],
  [UsersThreeIcon, "Respect contact choices", "Organize leads by campaign and check voice consent and do-not-call status before outreach."],
  [HeadsetIcon, "Keep people involved", "Give teammates role-based access to private call reviews and leave notes for human follow-up."],
] as const;

export function Capabilities() {
  return <section className="pai-wrap pai-product" id="product" tabIndex={-1}>
    <div className="pai-section-label">Why PAI</div>
    <h2>Built for financial conversations.</h2>
    <div>{features.map(([Icon,title,body]) => <SpotlightCard key={title} className="pai-spotlight" spotlightColor="#ff6392">
      <Icon aria-hidden weight="duotone" className="size-9" />
      <h3>{title}</h3><p>{body}</p>
    </SpotlightCard>)}</div>
  </section>;
}

const questions = [
  ["Which languages can I try?", "The sample switches between English and conversational Hindi mixed with English. In the workspace, available languages depend on the agent and its speech providers."],
  ["Is this a live call?", "The public demo plays a prerecorded synthetic conversation. It never uses your microphone. Workspace owners and admins can test an agent live in the browser with microphone permission."],
  ["Who can access recordings?", "Workspace permissions control access to call recordings and transcripts. Audio is stored privately when recording is enabled. Share links give access to anyone with the link until it expires."],
  ["How do I import contacts?", "Upload a CSV or Excel workbook with name and phone_number columns. Review the matches and issues before confirming the import. Extra fields can be kept as lead metadata."],
  ["What services can I use?", "PAI connects to a Pipecat voice service. Your configured providers determine the available models and voices, including Gemini, Deepgram, Google Cloud and Cartesia."],
  ["Can a campaign call my contacts today?", "You can prepare and simulate campaigns. Live outbound telephony remains disabled. A browser test never places a phone call."],
];

export function Questions() {
  return <section className="pai-wrap pai-faq" id="faq" tabIndex={-1}>
    <div><div className="pai-section-label">FAQ</div><h2>Common questions</h2></div>
    <div>{questions.map(([title,body]) => <Collapsible key={title}>
      <h3><CollapsibleTrigger>{title}<PlusIcon aria-hidden /></CollapsibleTrigger></h3>
      <CollapsibleContent><p>{body}</p></CollapsibleContent>
    </Collapsible>)}</div>
  </section>;
}
