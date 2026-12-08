"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Activity, BarChart3, Bot, Cable, ChevronLeft, GitBranch, LayoutDashboard, Megaphone, MessageSquare, Phone, Settings, Users, type LucideIcon } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { OrganizationSwitcher } from "@/components/organization-switcher";
const groups: { name: string; items: [string, string, LucideIcon][] }[] = [
  { name: "Workspace", items: [["Overview", "overview", LayoutDashboard], ["Leads", "leads", Users], ["Conversations", "conversations", MessageSquare], ["Calls", "calls", Phone]] },
  { name: "Automation", items: [["Campaigns", "campaigns", Megaphone], ["AI Agents", "agents", Bot], ["Workflows", "workflows", GitBranch]] },
  { name: "Intelligence", items: [["Analytics", "analytics", BarChart3]] },
  { name: "Administration", items: [["Integrations", "integrations", Cable], ["Settings", "settings", Settings]] },
];
export function DashboardShell({ children, name }: { children: React.ReactNode; name: string }) {
  const [collapsed, setCollapsed] = useState(false); const path = usePathname(); const router = useRouter();
  return <div className={`dashboard ${collapsed ? "is-collapsed" : ""}`}><aside className="nav-panel"><div className="nav-brand"><Activity size={22} /><strong>Engage <span>AI</span></strong><button aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={() => setCollapsed(!collapsed)}><ChevronLeft size={17} /></button></div><div className="workspace-label"><span className="workspace-avatar">W</span><div><strong>Workspace</strong><small>Customer engagement</small></div></div><OrganizationSwitcher /><nav aria-label="Main navigation">{groups.map(group => <div className="nav-group" key={group.name}><p>{group.name}</p>{group.items.map(([label, slug, Icon]) => <Link title={label} aria-current={path === `/${slug}` ? "page" : undefined} className={path === `/${slug}` ? "active" : ""} href={`/${slug}`} key={slug}><Icon size={17} /><span>{label}</span></Link>)}</div>)}</nav><div className="nav-footer"><span className="user-avatar">{name.slice(0,1).toUpperCase()}</span><span className="user-name">{name}</span><button onClick={async () => { await authClient.signOut(); router.push("/login"); router.refresh(); }}>Sign out</button></div></aside><div className="dashboard-main"><header className="topbar"><span>Workspace</span><span className="slash">/</span><strong>{groups.flatMap(g => g.items).find(i => `/${i[1]}` === path)?.[0] ?? "Dashboard"}</strong><span className="topbar-right">Customer engagement platform</span></header><main className="page-content">{children}</main></div></div>;
}

