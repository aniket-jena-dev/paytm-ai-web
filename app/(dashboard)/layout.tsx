import { Suspense } from "react";
import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard-shell";
import { getWorkspaceAccess } from "@/lib/authorization";
import Loading from "./loading";

async function AuthenticatedLayout({ children }: { children: React.ReactNode }) {
  const access = await getWorkspaceAccess();
  if (!access) redirect("/login");

  return (
    <DashboardShell name={access.user.name} activeId={access.active?.id}
      workspaces={access.memberships.map(({ id, name }) => ({ id, name }))}>
      {children}
    </DashboardShell>
  );
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<Loading />}><AuthenticatedLayout>{children}</AuthenticatedLayout></Suspense>;
}
