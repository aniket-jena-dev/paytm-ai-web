import type { Metadata } from "next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmailInviteForm } from "@/features/settings/email-invite-form";

export const metadata: Metadata = {
  title: "Accept invitation | PAI",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default function EmailInvitePage() {
  return (
    <main className="auth-page">
      <Card className="w-full max-w-md">
        <CardHeader>
          <p className="auth-brand">PAI (Paytm AI)</p>
          <CardTitle><h1>Join your workspace</h1></CardTitle>
          <CardDescription>Confirm your name to accept your email invitation and open the workspace.</CardDescription>
        </CardHeader>
        <CardContent><EmailInviteForm /></CardContent>
      </Card>
    </main>
  );
}
