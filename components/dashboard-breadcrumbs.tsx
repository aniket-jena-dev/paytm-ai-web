"use client";

import Link from "next/link";
import { Fragment, useSyncExternalStore } from "react";
import {
  Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { getWorkspaceSection } from "@/lib/workspace-navigation";

const workspace = { label: "Workspace", href: "/overview" };

const routeLabels: Record<string, string> = {
  "/agents/new": "New agent",
  "/campaigns/new": "New campaign",
  "/leads/import": "Import contacts",
  "/settings/preferences": "Preferences",
  "/settings/team": "Team",
};

const detailLabels: Record<string, string> = {
  agents: "Agent details",
  campaigns: "Campaign details",
  calls: "Call details",
  leads: "Lead details",
  settings: "Workspace settings",
};

export function getDashboardBreadcrumb(path: string) {
  const normalizedPath = path.replace(/\/+$/, "");
  const [, section, child, detail] = normalizedPath.split("/");
  if (!section || section === "overview") {
    return { parents: [], current: "Overview", detail: false };
  }

  const destination = getWorkspaceSection(section);
  if (!destination) return { parents: [workspace], current: "Page not found", detail: false };
  if (!child) return { parents: [workspace], current: destination.label, detail: false };

  const parents = [workspace, { label: destination.label, href: "/" + section }];
  if (section === "leads" && child === "import" && detail) {
    parents.push({ label: "Import contacts", href: "/leads/import" });
    return { parents, current: "Import details", detail: true };
  }
  return {
    parents,
    current: routeLabels[normalizedPath] ?? detailLabels[section] ?? "Details",
    detail: true,
  };
}

const getServerHeading = () => "";
const skipHeadingSubscription = () => () => {};

export const workspacePageContentId = "workspace-page-content";

function subscribeToPageHeading(onChange: () => void) {
  const node = document.getElementById(workspacePageContentId);
  if (!node) return () => {};

  const observer = new MutationObserver(onChange);
  observer.observe(node, {
    attributes: true, attributeFilter: ["hidden"], characterData: true, childList: true, subtree: true,
  });
  return () => observer.disconnect();
}

export function DashboardBreadcrumbs({ path }: { path: string }) {
  const { parents, current, detail } = getDashboardBreadcrumb(path);
  const heading = useSyncExternalStore(
    detail ? subscribeToPageHeading : skipHeadingSubscription,
    () => {
      const node = detail && document.getElementById(workspacePageContentId);
      if (!node) return "";
      const pageHeading = [...node.querySelectorAll<HTMLHeadingElement>("h1[data-page-path]")]
        .find((candidate) => candidate.dataset.pagePath === path && !candidate.closest("[hidden]"));
      return pageHeading?.textContent?.trim() ?? "";
    },
    getServerHeading,
  );

  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="flex-nowrap">
        {parents.map(({ href, label }) => (
          <Fragment key={href}>
            <BreadcrumbItem className="hidden shrink-0 sm:inline-flex">
              <BreadcrumbLink asChild><Link href={href}>{label}</Link></BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="hidden shrink-0 sm:block" />
          </Fragment>
        ))}
        <BreadcrumbItem className="min-w-0">
          <BreadcrumbPage className="truncate">{heading || current}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
