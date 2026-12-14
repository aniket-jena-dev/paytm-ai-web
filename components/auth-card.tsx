import Link from "next/link";
import { ArrowUpRightIcon } from "@phosphor-icons/react/dist/ssr/ArrowUpRight";
import { AuthForm } from "@/components/auth-form";
import { Brand, ThemeToggle } from "@/components/public-brand";
import { VoiceSculpture } from "@/features/landing/voice-sculpture";
import "@fontsource-variable/dm-sans";
import "./auth.css";

export function AuthCard({ register = false }: { register?: boolean }) {
  const headingId = register ? "signup-heading" : "login-heading";
  return (
    <main className="pai-auth">
      <div className="pai-auth-panel">
        <header>
          <Brand href="/" />
          <ThemeToggle />
        </header>
        <section className="pai-auth-content" aria-labelledby={headingId}>
          <h1 id={headingId}>{register ? "Create your account" : "Welcome back"}</h1>
          <p>{register ? "Get started with PAI using your email." : "Sign in to your PAI workspace."}</p>
          <AuthForm register={register} />
          <p className="pai-auth-switch">
            {register ? "Already have an account?" : "New to PAI?"}{" "}
            <Link href={register ? "/login" : "/register"}>
              {register ? "Sign in" : "Create an account"}
            </Link>
          </p>
        </section>
      </div>

      <aside className="pai-auth-story" aria-label="Meet Meera">
        <VoiceSculpture />
        <div>
          <h2>One conversation.<br />Two languages.</h2>
          <Link href="/#voice-demo">
            Hear Meera in English and Hinglish
            <ArrowUpRightIcon weight="bold" aria-hidden />
          </Link>
        </div>
      </aside>
    </main>
  );
}
