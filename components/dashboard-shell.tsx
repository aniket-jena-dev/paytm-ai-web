"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { DashboardBreadcrumbs, workspacePageContentId } from "@/components/dashboard-breadcrumbs";
import { WorkspaceMenu, type Workspace } from "@/components/workspace-menu";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { PlaybackProvider } from "@/features/voice/recording-player";
import { TooltipProvider } from "@/components/ui/tooltip";

export function DashboardShell({ children, name, workspaces, activeId, role, sidebarOpen }: {
  children: React.ReactNode;
  name: string;
  workspaces: Workspace[];
  activeId?: string;
  role?: string;
  sidebarOpen: boolean;
}) {
  const path = usePathname();
  const previousPath = useRef(path);
  useEffect(() => {
    if (previousPath.current === path) return;
    previousPath.current = path;
    const pageContent = document.getElementById(workspacePageContentId);
    if (!pageContent) return;

    let frame = 0;
    const focusHeading = () => {
      const heading = [...pageContent.querySelectorAll<HTMLElement>("h1[data-page-path]")]
        .find((candidate) => candidate.dataset.pagePath === path && !candidate.closest("[hidden]"));
      if (!heading) return;
      observer.disconnect();
      frame = requestAnimationFrame(() => {
        const active = document.activeElement;
        // A streamed page may finish after the user has already moved elsewhere.
        if (active === document.body || active?.id === "workspace-content" || (active && !active.isConnected)) {
          heading.focus({ preventScroll: true });
        }
      });
    };
    const observer = new MutationObserver(focusHeading);
    observer.observe(pageContent, {
      attributes: true, attributeFilter: ["hidden"], childList: true, subtree: true,
    });
    focusHeading();
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [path]);

  return (
    <TooltipProvider delayDuration={200}>
      <SidebarProvider defaultOpen={sidebarOpen} className="dashboard">
        <a href="#workspace-content" className="skip-link">Skip to content</a>
        <AppSidebar role={role} />
        <SidebarInset className="min-w-0" id="workspace-content" tabIndex={-1}>
          <header className="topbar">
            <SidebarTrigger className="mobile-tap" aria-label="Toggle navigation" />
            <DashboardBreadcrumbs path={path} />
            <WorkspaceMenu name={name} workspaces={workspaces} activeId={activeId} />
          </header>
          <div className="page-content" id={workspacePageContentId}><PlaybackProvider key={activeId + ":" + role}>{children}</PlaybackProvider></div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}

