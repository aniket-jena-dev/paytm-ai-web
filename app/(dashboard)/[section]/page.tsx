import { CircleDashed } from "lucide-react";
import { notFound } from "next/navigation";
import { Suspense } from "react";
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
      <section className="empty-panel">
        <span className="empty-icon"><CircleDashed size={24} /></span>
        <h2>{title} is coming soon</h2>
      </section>
    </>
  );
}
