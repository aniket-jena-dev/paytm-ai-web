"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AppSidebar, sectionTitle } from "@/components/app-sidebar";
import { WorkspaceMenu, type Workspace } from "@/components/workspace-menu";
import {
  Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";

export function DashboardShell({ children, name, workspaces, activeId, sidebarOpen }: {
  children: React.ReactNode;
  name: string;
  workspaces: Workspace[];
  activeId?: string;
  sidebarOpen: boolean;
}) {
  const [, section] = usePathname().split("/");

  return (
    <TooltipProvider delayDuration={200}>
      <SidebarProvider defaultOpen={sidebarOpen} className="dashboard">
        <a href="#workspace-content" className="skip-link">Skip to content</a>
        <AppSidebar />
        <SidebarInset className="min-w-0" id="workspace-content" tabIndex={-1}>
          <header className="topbar">
            <SidebarTrigger aria-label="Toggle navigation" />
            <Breadcrumb className="min-w-0">
              <BreadcrumbList className="flex-nowrap">
                <BreadcrumbItem className="hidden sm:inline-flex">
                  <BreadcrumbLink asChild><Link href="/overview">Workspace</Link></BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator className="hidden sm:block" />
                <BreadcrumbItem className="hidden min-[420px]:inline-flex">
                  <BreadcrumbPage>{sectionTitle(section)}</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
            <WorkspaceMenu name={name} workspaces={workspaces} activeId={activeId} />
          </header>
          <div className="page-content">{children}</div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}

