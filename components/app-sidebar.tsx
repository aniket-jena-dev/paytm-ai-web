"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { CaretRightIcon } from "@phosphor-icons/react/dist/ssr/CaretRight";
import { WaveformIcon as Activity } from "@phosphor-icons/react/dist/ssr/Waveform";
import { ChartBarIcon as BarChart3 } from "@phosphor-icons/react/dist/ssr/ChartBar";
import { RobotIcon as Bot } from "@phosphor-icons/react/dist/ssr/Robot";
import { PlugsConnectedIcon as Cable } from "@phosphor-icons/react/dist/ssr/PlugsConnected";
import { TreeStructureIcon as GitBranch } from "@phosphor-icons/react/dist/ssr/TreeStructure";
import { SquaresFourIcon as LayoutDashboard } from "@phosphor-icons/react/dist/ssr/SquaresFour";
import { MegaphoneSimpleIcon as Megaphone } from "@phosphor-icons/react/dist/ssr/MegaphoneSimple";
import { ChatsCircleIcon as MessageSquare } from "@phosphor-icons/react/dist/ssr/ChatsCircle";
import { PhoneCallIcon as Phone } from "@phosphor-icons/react/dist/ssr/PhoneCall";
import { GearSixIcon as Settings } from "@phosphor-icons/react/dist/ssr/GearSix";
import { UsersThreeIcon as Users } from "@phosphor-icons/react/dist/ssr/UsersThree";
import { AddressBookIcon as AddressBook } from "@phosphor-icons/react/dist/ssr/AddressBook";
import { visibleWorkspaceNavigation } from "@/lib/workspace-navigation";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel,
  SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar,
} from "@/components/ui/sidebar";

const icons = {
  overview: LayoutDashboard, leads: AddressBook, conversations: MessageSquare, calls: Phone,
  campaigns: Megaphone, agents: Bot, workflows: GitBranch, analytics: BarChart3,
  integrations: Cable, settings: Settings, members: Users,
};

export function AppSidebar({ role }: { role?: string }) {
  const [, section] = usePathname().split("/");
  const { state, isMobile, setOpenMobile, closeMobileForNavigation } = useSidebar();
  const [groups, setGroups] = useState<Record<string, boolean>>({});
  // The icon rail has no group headings, so all permitted destinations must stay reachable.
  const iconOnly = !isMobile && state === "collapsed";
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
                <span className="brand-mark"><Activity weight="bold" aria-hidden="true" /></span>
                <span className="font-semibold group-data-[collapsible=icon]:hidden">PAI</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="Main navigation">
          {visibleWorkspaceNavigation(role).map(({ name, items }) => (
            <Collapsible key={name} asChild open={iconOnly || (groups[name] ?? true)}
              onOpenChange={open => setGroups(previous => ({ ...previous, [name]: open }))}>
              <SidebarGroup>
                {!iconOnly && <SidebarGroupLabel asChild className="mobile-tap cursor-pointer justify-between hover:bg-sidebar-accent hover:text-sidebar-accent-foreground">
                  <CollapsibleTrigger className="group/section">
                    {name}
                    <CaretRightIcon weight="bold" aria-hidden="true"
                      className="motion-safe:transition-transform group-aria-expanded/section:rotate-90" />
                  </CollapsibleTrigger>
                </SidebarGroupLabel>}
                <CollapsibleContent asChild>
                  <SidebarGroupContent>
                    <SidebarMenu>
                      {items.map(({ label, slug }) => {
                        const Icon = icons[slug];
                        return (
                          <SidebarMenuItem key={slug}>
                            <SidebarMenuButton asChild isActive={section === slug} tooltip={label}>
                              <Link href={"/" + slug} onNavigate={() => closeMobile(slug)} aria-label={label}
                                aria-current={section === slug ? "page" : undefined}>
                                <Icon weight="duotone" aria-hidden="true" /><span>{label}</span>
                              </Link>
                            </SidebarMenuButton>
                          </SidebarMenuItem>
                        );
                      })}
                    </SidebarMenu>
                  </SidebarGroupContent>
                </CollapsibleContent>
              </SidebarGroup>
            </Collapsible>
          ))}
        </nav>
      </SidebarContent>
    </Sidebar>
  );
}
