import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { JoinWorkspaceForm } from "@/features/settings/join-form";

export default function JoinWorkspacePage() {
  return (
    <main className="auth-page">
      <Card className="w-full max-w-md">
        <CardHeader>
          <p className="auth-brand">PAI (Paytm AI)</p>
          <CardTitle><h1>Join a workspace</h1></CardTitle>
          <CardDescription>Accept the invitation using the account it was sent to.</CardDescription>
        </CardHeader>
        <CardContent><JoinWorkspaceForm /></CardContent>
      </Card>
    </main>
  );
}
