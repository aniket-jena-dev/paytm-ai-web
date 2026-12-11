import { Suspense } from "react";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { DashboardShell } from "@/components/dashboard-shell";
import { getWorkspaceAccess } from "@/lib/authorization";
import Loading from "./loading";

async function AuthenticatedLayout({ children }: { children: React.ReactNode }) {
  const [access, cookieStore] = await Promise.all([getWorkspaceAccess(), cookies()]);
  if (!access) redirect("/login");

  return (
    <DashboardShell name={access.user.name} activeId={access.active?.id} role={access.active?.role}
      sidebarOpen={cookieStore.get("sidebar_state")?.value !== "false"}
      workspaces={access.memberships.map(({ id, name }) => ({ id, name }))}>
      {children}
    </DashboardShell>
  );
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<Loading />}><AuthenticatedLayout>{children}</AuthenticatedLayout></Suspense>;
}
