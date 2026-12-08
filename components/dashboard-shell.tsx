"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { getWorkspaceSection } from "@/lib/workspace-navigation";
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
  const path = usePathname();
  const [, section] = path.split("/");
  const previousPath = useRef(path);
  useEffect(() => {
    if (previousPath.current === path) return;
    previousPath.current = path;
    const main = document.getElementById("workspace-content");
    if (!main) return;

    let frame = 0;
    const focusHeading = () => {
      const heading = [...main.querySelectorAll<HTMLElement>("h1[data-page-path]")]
        .find((candidate) => candidate.dataset.pagePath === path);
      if (!heading) return;
      observer.disconnect();
      frame = requestAnimationFrame(() => {
        const active = document.activeElement;
        // A streamed page may finish after the user has already moved elsewhere.
        if (active === document.body || active === main || (active && !active.isConnected)) {
          heading.focus({ preventScroll: true });
        }
      });
    };
    const observer = new MutationObserver(focusHeading);
    observer.observe(main, { childList: true, subtree: true });
    focusHeading();
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [path]);

  return (
    <TooltipProvider delayDuration={200}>
      <SidebarProvider defaultOpen={sidebarOpen} className="dashboard">
        <a href="#workspace-content" className="skip-link">Skip to content</a>
        <AppSidebar />
        <SidebarInset className="min-w-0" id="workspace-content" tabIndex={-1}>
          <header className="topbar">
            <SidebarTrigger className="mobile-tap" aria-label="Toggle navigation" />
            <Breadcrumb className="min-w-0">
              <BreadcrumbList className="flex-nowrap">
                <BreadcrumbItem className="hidden sm:inline-flex">
                  <BreadcrumbLink asChild><Link href="/overview">Workspace</Link></BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator className="hidden sm:block" />
                <BreadcrumbItem className="hidden min-[420px]:inline-flex">
                  <BreadcrumbPage>{getWorkspaceSection(section)?.label ?? "Workspace"}</BreadcrumbPage>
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

