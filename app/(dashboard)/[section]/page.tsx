import { CircleDashed } from "lucide-react";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { WorkspaceEmpty } from "@/components/workspace-empty";
import Loading from "../loading";

const sections = new Map([
  ["leads", "Leads"], ["conversations", "Conversations"], ["calls", "Calls"],
  ["campaigns", "Campaigns"], ["agents", "AI Agents"], ["workflows", "Workflows"],
  ["analytics", "Analytics"], ["integrations", "Integrations"], ["settings", "Settings"],
]);

export default function Section({ params }: { params: Promise<{ section: string }> }) {
  return <Suspense fallback={<Loading />}><SectionContent params={params} /></Suspense>;
}

async function SectionContent({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const title = sections.get(section);
  if (!title) notFound();

  return (
    <>
      <header className="page-heading"><h1>{title}</h1></header>
      <WorkspaceEmpty icon={<CircleDashed />} title={title + " is coming soon"} />
    </>
  );
}
