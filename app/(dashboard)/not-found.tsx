import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WorkspaceEmpty } from "@/components/workspace-empty";

export default function WorkspaceNotFound() {
  return (
    <WorkspaceEmpty icon={<SearchX />} title="Page not found"
      description="This page may have moved or the record may be unavailable in your workspace.">
      <Button asChild><Link href="/overview">Back to overview</Link></Button>
    </WorkspaceEmpty>
  );
}
