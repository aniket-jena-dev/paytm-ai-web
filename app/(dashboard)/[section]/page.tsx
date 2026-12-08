import { notFound } from "next/navigation";
import { Suspense } from "react";
const sections: Record<string, string> = { overview: "Overview", leads: "Leads", conversations: "Conversations", calls: "Calls", campaigns: "Campaigns", agents: "AI Agents", workflows: "Workflows", analytics: "Analytics", integrations: "Integrations", settings: "Settings" };
export default function Section({ params }: { params: Promise<{ section: string }> }) {
  return <Suspense fallback={<div className="empty-panel" aria-busy="true">Loading page…</div>}><SectionContent params={params} /></Suspense>;
}

async function SectionContent({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params; const title = sections[section]; if (!title) notFound();
  return <><div className="page-heading"><div><p className="eyebrow">WORKSPACE</p><h1>{title}</h1><p>Customer engagement workspace</p></div><span className="status-label">Foundation</span></div><div className="empty-panel"><div className="empty-icon">✦</div><h2>{section === "overview" ? "Your workspace starts here" : `${title} is coming soon`}</h2><p>This section will be available as the platform is built.</p></div></>;
}
