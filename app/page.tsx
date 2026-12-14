import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { cache, Suspense } from "react";
import { ArrowUpRightIcon } from "@phosphor-icons/react/dist/ssr/ArrowUpRight";
import { Button } from "@/components/ui/button";
import { auth } from "@/lib/auth";
import { Brand } from "@/components/public-brand";
import { Navigation } from "@/features/landing/navigation";
import { VoiceDemo } from "@/features/landing/voice-demo";
import { ProductTour } from "@/features/landing/product-tour";
import { Providers, UseCases, Security, Questions } from "@/features/landing/sections";
import { Conversation } from "@/features/landing/conversation";
import { ScrollMotion } from "@/features/landing/scroll-motion";
import "@fontsource-variable/dm-sans";
import "@/features/landing/landing.css";

const title = "PAI | Bilingual voice AI for financial teams";
const description = "Build and test English and Hinglish voice agents, prepare campaign audiences and review calls with your team. Hear a sample conversation with Meera.";
export const metadata: Metadata = {
  title, description,
  openGraph: { title, description, images: [{ url: "/pai-preview.jpg", width: 1200, height: 630, alt: "PAI voice agent demo in English and Hinglish" }] },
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
    <ScrollMotion />
    <Navigation><Entry /></Navigation>
    <main>
      <VoiceDemo />
      <Providers />
      <ProductTour />
      <Conversation />
      <UseCases />
      <Security />
      <Questions />
      <section className="pai-start">
        <h2>Give your team a voice.</h2>
        <Entry footer />
      </section>
    </main>
    <footer className="pai-wrap">
      <div className="pai-footer-intro"><Brand /><p>Bilingual voice AI for financial teams.</p></div>
      <div><strong>Product</strong><a href="#voice-demo">Voice demo</a><a href="#how-it-works">Product tour</a><a href="#product">Call walkthrough</a><a href="#use-cases">Use cases</a></div>
      <div><strong>Workspace</strong><Link prefetch={false} href="/login">Sign in</Link><Link prefetch={false} href="/register">Get started</Link><a href="#security">Security</a></div>
      <div><strong>Resources</strong><a href="#faq">FAQs</a>
        <a href="https://github.com/aniket-jena-dev/paytm-ai-web">Web on GitHub</a>
        <a href="https://github.com/aniket-jena-dev/paytm-ai-voice-agent-service">Voice on GitHub</a>
      </div>
      <div className="pai-footer-base"><p>© 2026 Air poker</p><a href="#top">Back to top ↑</a></div>
    </footer>
  </div>;
}
