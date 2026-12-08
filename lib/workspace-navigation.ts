export const navigation = [
  { name: "Workspace", items: [
    { slug: "overview", label: "Overview", available: true },
    { slug: "leads", label: "Leads", available: true },
    { slug: "conversations", label: "Conversations", available: false },
    { slug: "calls", label: "Calls", available: false },
  ] },
  { name: "Automation", items: [
    { slug: "campaigns", label: "Campaigns", available: false },
    { slug: "agents", label: "AI Agents", available: false },
    { slug: "workflows", label: "Workflows", available: false },
  ] },
  { name: "Intelligence", items: [{ slug: "analytics", label: "Analytics", available: false }] },
  { name: "Administration", items: [
    { slug: "integrations", label: "Integrations", available: false },
    { slug: "settings", label: "Settings", available: false },
  ] },
] as const;

const sections = navigation.flatMap(({ items }) => [...items] as (typeof navigation)[number]["items"][number][]);

export function getWorkspaceSection(slug: string) {
  return sections.find((section) => section.slug === slug);
}
