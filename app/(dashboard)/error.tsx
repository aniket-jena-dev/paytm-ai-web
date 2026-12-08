"use client";

import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WorkspaceEmpty } from "@/components/workspace-empty";

export default function WorkspaceError({ retry }: { retry: () => void }) {
  return (
    <WorkspaceEmpty icon={<CircleAlert />} title="Workspace data could not load"
      description="Retry to reconnect and load the page.">
      <Button onClick={retry}>Try again</Button>
    </WorkspaceEmpty>
  );
}
