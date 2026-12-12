"use client";

import { WarningCircleIcon as CircleAlert } from "@phosphor-icons/react/dist/ssr/WarningCircle";
import { Button } from "@/components/ui/button";
import { WorkspaceEmpty } from "@/components/workspace-empty";

export default function WorkspaceError({ retry }: { retry: () => void }) {
  return (
    <WorkspaceEmpty icon={<CircleAlert weight="duotone" aria-hidden="true" />} title="Workspace data could not load"
      description="Retry to reconnect and load the page.">
      <Button onClick={retry}>Try again</Button>
    </WorkspaceEmpty>
  );
}
