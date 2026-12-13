import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { cache, Suspense } from "react";
import { ArrowUpRightIcon } from "@phosphor-icons/react/dist/ssr/ArrowUpRight";
import { Button } from "@/components/ui/button";
import { auth } from "@/lib/auth";
import { Brand, Navigation } from "@/features/landing/navigation";
import { VoiceDemo } from "@/features/landing/voice-demo";
import { ProductTour } from "@/features/landing/product-tour";
import { Capabilities, Questions } from "@/features/landing/sections";
import "@fontsource-variable/dm-sans";
import "@/features/landing/landing.css";

const title = "PAI — Financial conversations that speak your language";
const description = "Hear Meera switch between English and Hinglish, then explore how PAI brings leads, voice agents and call reviews into one workspace.";
export const metadata: Metadata = {
  title, description,
  openGraph: { title, description, images: ["/pai-preview.jpg"] },
  metadataBase: new URL("https://paytm-ai-web.vercel.app"),
};

const signedIn = cache(async () => {
  const request = await headers();
  if (!request.has("cookie")) return false;
  try {
    return Boolean(await auth.api.getSession({ headers: request }));
  } catch {
    // The public demo stays available if session storage is offline.
    return false;
  }
});

function Actions({ member = false, footer = false }) {
  return <>
    {!member && !footer && <Link className="pai-signin" prefetch={false} href="/login">Sign in</Link>}
    <Button asChild className="pai-cta">
      <Link href={member ? "/overview" : "/register"} prefetch={false}>
        {member ? "Open dashboard" : footer ? "Create your workspace" : "Get started"}
        <ArrowUpRightIcon weight="bold" aria-hidden />
      </Link>
    </Button>
  </>;
}

async function SessionActions({ footer }: { footer: boolean }) {
  return <Actions member={await signedIn()} footer={footer} />;
}

function Entry({ footer = false }) {
  return <Suspense fallback={<Actions footer={footer} />}><SessionActions footer={footer} /></Suspense>;
}

export default function Home() {
  return <div className="landing" id="top">
    <Navigation><Entry /></Navigation>
    <main>
      <VoiceDemo />
      <ProductTour />
      <Capabilities />
      <Questions />
      <section className="pai-start">
        <h2>Meet your next customer in their language.</h2>
        <Entry footer />
      </section>
    </main>
    <footer className="pai-wrap">
      <Brand />
      <p>Built by Air poker · Independent hackathon prototype</p>
      <a href="/pai-pitch.pdf">Pitch deck</a>
      <a href="https://github.com/aniket-jena-dev/paytm-ai-web">Web on GitHub</a>
      <a href="https://github.com/aniket-jena-dev/paytm-ai-voice-agent-service">Voice on GitHub</a>
    </footer>
  </div>;
}
