"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity, BarChart3, Bot, Cable, GitBranch, LayoutDashboard,
  Megaphone, MessageSquare, Phone, Settings, Users, type LucideIcon,
} from "lucide-react";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel,
  SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar,
} from "@/components/ui/sidebar";

const groups: { name: string; items: [string, string, LucideIcon][] }[] = [
  { name: "Workspace", items: [
    ["Overview", "overview", LayoutDashboard], ["Leads", "leads", Users],
    ["Conversations", "conversations", MessageSquare], ["Calls", "calls", Phone],
  ] },
  { name: "Automation", items: [
    ["Campaigns", "campaigns", Megaphone], ["AI Agents", "agents", Bot], ["Workflows", "workflows", GitBranch],
  ] },
  { name: "Intelligence", items: [["Analytics", "analytics", BarChart3]] },
  { name: "Administration", items: [["Integrations", "integrations", Cable], ["Settings", "settings", Settings]] },
];

export function sectionTitle(section: string) {
  return groups.flatMap(({ items }) => items).find(([, slug]) => slug === section)?.[0] ?? "Workspace";
}

export function AppSidebar() {
  const [, section] = usePathname().split("/");
  const { setOpenMobile } = useSidebar();
  const closeMobile = () => setOpenMobile(false);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild size="lg" tooltip="PAI overview">
              <Link href="/overview" onClick={closeMobile} aria-label="PAI (Paytm AI) overview">
                <span className="brand-mark"><Activity /></span>
                <span className="font-semibold group-data-[collapsible=icon]:hidden">PAI</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="Main navigation">
          {groups.map(({ name, items }) => (
            <SidebarGroup key={name}>
              <SidebarGroupLabel>{name}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {items.map(([label, slug, Icon]) => (
                    <SidebarMenuItem key={slug}>
                      <SidebarMenuButton asChild isActive={section === slug} tooltip={label}>
                        <Link href={"/" + slug} onClick={closeMobile} aria-label={label}
                          aria-current={section === slug ? "page" : undefined}>
                          <Icon /><span>{label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>
    </Sidebar>
  );
}
