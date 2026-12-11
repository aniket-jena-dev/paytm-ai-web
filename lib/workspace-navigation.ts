import { hasWorkspacePermission, type WorkspacePermission } from "./workspace-permissions";

export const navigation = [
  { name: "Workspace", items: [
    { slug: "overview", label: "Overview", available: true },
    { slug: "leads", label: "Leads", available: true },
    { slug: "conversations", label: "Conversations", available: false },
    { slug: "calls", label: "Calls", available: true },
  ] },
  { name: "Automation", items: [
    { slug: "campaigns", label: "Campaigns", available: true },
    { slug: "agents", label: "AI Agents", available: true, permission: "voice:manage" },
    { slug: "workflows", label: "Workflows", available: false },
  ] },
  { name: "Intelligence", items: [{ slug: "analytics", label: "Analytics", available: false }] },
  { name: "Administration", items: [
    { slug: "integrations", label: "Integrations", available: false },
    { slug: "members", label: "Members", available: true, permission: "team:manage" },
    { slug: "settings", label: "Settings", available: true },
  ] },
] as const satisfies readonly { name: string; items: readonly { slug: string; label: string; available: boolean; permission?: WorkspacePermission }[] }[];

const sections = navigation.flatMap(({ items }) => [...items] as (typeof navigation)[number]["items"][number][]);

export function getWorkspaceSection(slug: string) {
  return sections.find((section) => section.slug === slug);
}

export function visibleWorkspaceNavigation(role?: string) {
  return navigation.map(({ name, items }) => ({
    name,
    items: items.filter((item) => item.available && (!('permission' in item) || hasWorkspacePermission(role, item.permission))),
  })).filter(({ items }) => items.length > 0);
}
