"use client";

import { WarningCircleIcon as CircleAlert } from "@phosphor-icons/react/dist/ssr/WarningCircle";
import { Button } from "@/components/ui/button";
import { WorkspaceEmpty } from "@/components/workspace-empty";

export default function AppError({ retry }: { retry: () => void }) {
  return (
    <main className="auth-page">
      <div className="w-full max-w-md">
        <p className="auth-brand">PAI (Paytm AI)</p>
        <WorkspaceEmpty icon={<CircleAlert weight="duotone" aria-hidden="true" />} title="Workspace unavailable"
          description="PAI couldn’t reach the workspace service. Try again in a moment.">
          <Button onClick={retry}>Try again</Button>
        </WorkspaceEmpty>
      </div>
    </main>
  );
}
