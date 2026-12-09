"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity, BarChart3, Bot, Cable, GitBranch, LayoutDashboard,
  Megaphone, MessageSquare, Phone, Settings, Users,
} from "lucide-react";
import { navigation } from "@/lib/workspace-navigation";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel,
  SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar,
} from "@/components/ui/sidebar";

const icons = {
  overview: LayoutDashboard, leads: Users, conversations: MessageSquare, calls: Phone,
  campaigns: Megaphone, agents: Bot, workflows: GitBranch, analytics: BarChart3,
  integrations: Cable, settings: Settings,
};

export function AppSidebar() {
  const [, section] = usePathname().split("/");
  const { setOpenMobile, closeMobileForNavigation } = useSidebar();
  function closeMobile(slug: string) {
    if (slug === section) setOpenMobile(false);
    else closeMobileForNavigation();
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild size="lg" tooltip="PAI overview"
              className="group-data-[collapsible=icon]:justify-center">
              <Link href="/overview" onNavigate={() => closeMobile("overview")} aria-label="PAI (Paytm AI) overview">
                <span className="brand-mark"><Activity /></span>
                <span className="font-semibold group-data-[collapsible=icon]:hidden">PAI</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="Main navigation">
          {navigation.map(({ name, items }) => (
            <SidebarGroup key={name}>
              <SidebarGroupLabel>{name}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {items.map(({ label, slug, available }) => {
                    const Icon = icons[slug];
                    return (
                      <SidebarMenuItem key={slug}>
                        {available ? (
                          <SidebarMenuButton asChild isActive={section === slug} tooltip={label}>
                            <Link href={"/" + slug} onNavigate={() => closeMobile(slug)} aria-label={label}
                              aria-current={section === slug ? "page" : undefined}>
                              <Icon /><span>{label}</span>
                            </Link>
                          </SidebarMenuButton>
                        ) : (
                          <SidebarMenuButton asChild tooltip={label + " · Coming soon"}>
                            <span aria-disabled="true">
                              <Icon /><span>{label}<span className="sr-only">, coming soon</span></span>
                            </span>
                          </SidebarMenuButton>
                        )}
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>
    </Sidebar>
  );
}
