"use client";

import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WorkspaceEmpty } from "@/components/workspace-empty";

export default function AppError({ retry }: { retry: () => void }) {
  return (
    <main className="auth-page">
      <div className="w-full max-w-md">
        <p className="auth-brand">PAI (Paytm AI)</p>
        <WorkspaceEmpty icon={<CircleAlert />} title="Workspace unavailable"
          description="PAI couldn’t reach the workspace service. Try again in a moment.">
          <Button onClick={retry}>Try again</Button>
        </WorkspaceEmpty>
      </div>
    </main>
  );
}
