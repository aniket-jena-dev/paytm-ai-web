import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { Card, CardDescription, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

export function AuthCard({ register = false }: { register?: boolean }) {
  return (
    <main className="auth-page">
      <Card className="w-full max-w-md">
        <CardHeader>
          <p className="auth-brand">PAI (Paytm AI)</p>
          <CardTitle><h1>{register ? "Create your account" : "Welcome back"}</h1></CardTitle>
          <CardDescription>{register ? "Get started with your workspace." : "Sign in to your workspace."}</CardDescription>
        </CardHeader>
        <CardContent><AuthForm register={register} /></CardContent>
        <CardFooter>
          <p>{register ? "Already have an account?" : "New here?"}{" "}
            <Link href={register ? "/login" : "/register"} className="auth-link">
              {register ? "Sign in" : "Create an account"}
            </Link>
          </p>
        </CardFooter>
      </Card>
    </main>
  );
}
