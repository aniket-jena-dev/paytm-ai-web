import { CircleDashedIcon as CircleDashed } from "@phosphor-icons/react/dist/ssr/CircleDashed";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { WorkspaceEmpty } from "@/components/workspace-empty";
import { getWorkspaceSection } from "@/lib/workspace-navigation";
import Loading from "../loading";

export default function Section({ params }: { params: Promise<{ section: string }> }) {
  return <Suspense fallback={<Loading />}><SectionContent params={params} /></Suspense>;
}

async function SectionContent({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const destination = getWorkspaceSection(section);
  if (!destination || destination.available) notFound();

  return (
    <>
      <header className="page-heading"><h1 tabIndex={-1} data-page-path={"/" + section}>{destination.label}</h1></header>
      <WorkspaceEmpty icon={<CircleDashed weight="duotone" aria-hidden="true" />} title="This page is coming soon" description="Use Overview or Leads to continue working." />
    </>
  );
}
