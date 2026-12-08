"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Activity, BarChart3, Bot, Cable, GitBranch, LayoutDashboard,
  Megaphone, MessageSquare, PanelLeft, Phone, Settings, Users,
} from "lucide-react";
import { WorkspaceMenu, type Workspace } from "@/components/workspace-menu";

const groups = [
  { name: "Workspace", items: [
    ["Overview", "overview", LayoutDashboard], ["Leads", "leads", Users],
    ["Conversations", "conversations", MessageSquare], ["Calls", "calls", Phone],
  ] },
  { name: "Automation", items: [
    ["Campaigns", "campaigns", Megaphone], ["AI Agents", "agents", Bot], ["Workflows", "workflows", GitBranch],
  ] },
  { name: "Intelligence", items: [["Analytics", "analytics", BarChart3]] },
  { name: "Administration", items: [["Integrations", "integrations", Cable], ["Settings", "settings", Settings]] },
] as const;

export function DashboardShell({ children, name, workspaces, activeId }: {
  children: React.ReactNode;
  name: string;
  workspaces: Workspace[];
  activeId?: string;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [, section] = usePathname().split("/");
  const title = groups.flatMap(({ items }) => [...items] as ReadonlyArray<readonly [string, string, unknown]>)
    .find(([, slug]) => slug === section)?.[0] ?? "Workspace";

  return (
    <div className={"dashboard" + (collapsed ? " is-collapsed" : "")}>
      <a href="#workspace-content" className="skip-link">Skip to content</a>
      <aside className="nav-panel">
        <Link className="nav-brand" href="/overview" aria-label="PAI (Paytm AI) overview">
          <span className="brand-mark"><Activity size={21} /></span><strong>PAI</strong>
        </Link>
        <nav aria-label="Main navigation">
          {groups.map(({ name, items }) => (
            <div className="nav-group" key={name}>
              <p>{name}</p>
              {items.map(([label, slug, Icon]) => (
                <Link key={slug} href={"/" + slug} title={label} aria-label={label}
                  aria-current={section === slug ? "page" : undefined}>
                  <Icon size={17} /><span>{label}</span>
                </Link>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      <div className="dashboard-main">
        <header className="topbar">
          <button className="icon-button sidebar-toggle" onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}><PanelLeft size={18} /></button>
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link href="/overview">Workspace</Link><span aria-hidden="true">/</span><strong>{title}</strong>
          </nav>
          <WorkspaceMenu name={name} workspaces={workspaces} activeId={activeId} />
        </header>
        <main className="page-content" id="workspace-content" tabIndex={-1}>{children}</main>
      </div>
    </div>
  );
}

