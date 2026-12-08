import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
export default function Register() { return <main className="auth-page"><div className="auth-card"><p className="brand">PAI <span>(Paytm AI)</span></p><h1>Create your account</h1><p>Get started with your workspace.</p><AuthForm register /><p>Already have an account? <Link href="/login">Sign in</Link></p></div></main>; }
