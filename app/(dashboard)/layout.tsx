import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { DashboardShell } from "@/components/dashboard-shell";
import { Suspense } from "react";
async function AuthenticatedLayout({ children }: { children: React.ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  return <DashboardShell name={session.user.name}>{children}</DashboardShell>;
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<div className="page-content">Loading workspace…</div>}><AuthenticatedLayout>{children}</AuthenticatedLayout></Suspense>;
}
