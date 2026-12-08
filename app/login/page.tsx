import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
export default function Login() { return <main className="auth-page"><div className="auth-card"><p className="brand">PAI <span>(Paytm AI)</span></p><h1>Welcome back</h1><p>Sign in to your workspace.</p><AuthForm /><p>New here? <Link href="/register">Create an account</Link></p></div></main>; }
