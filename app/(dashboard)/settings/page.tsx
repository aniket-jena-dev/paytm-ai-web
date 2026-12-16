import { Suspense } from "react";
import { SlidersHorizontalIcon as Settings2 } from "@phosphor-icons/react/dist/ssr/SlidersHorizontal";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { WorkspaceEmpty } from "@/components/workspace-empty";
import { readWorkspaceSettings } from "@/features/settings/data";
import { RenameWorkspace } from "@/features/settings/forms";
import { WorkspaceControls } from "@/features/settings/workspace-controls";
import { NotificationSettings } from "@/features/notifications/settings";
import { vapid } from "@/features/notifications/transport";
import { canAccess, memberControls } from "@/lib/workspace-policy";
import { getAuthorizedWorkspace } from "@/lib/authorization";
import { hasWorkspacePermission, roleLabels, workspaceRoles, type WorkspacePermission } from "@/lib/workspace-permissions";
import Loading from "../loading";

const permissionRows = [
  ["View workspace data", "workspace:view"],
  [memberControls["contacts:import"], "contacts:import"],
  [memberControls["leads:edit"], "leads:edit"],
  ["Record Do Not Call requests", "leads:opt-out"],
  [memberControls["campaigns:manage"], "campaigns:manage"],
  ["Manage and test voice agents", "voice:manage"],
  [memberControls["calls:artifacts"], "calls:artifacts"],
  ["Create public recording links", "calls:share"],
  ["Rename workspace", "workspace:manage"],
  ["Manage team access", "team:manage"],
] as const satisfies readonly [string, WorkspacePermission][];

async function SettingsContent() {
  const access = await getAuthorizedWorkspace("workspace:view");
  if (!access) return <WorkspaceEmpty icon={<Settings2 weight="duotone" aria-hidden="true" />} title="Choose a workspace"
    description="Select a workspace to view settings and your access." />;

  const workspace = await readWorkspaceSettings(access.organizationId);
  if (!workspace) return <WorkspaceEmpty icon={<Settings2 weight="duotone" aria-hidden="true" />} title="Workspace unavailable"
    description="Switch to another workspace to continue." />;

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle><h2>Workspace details</h2></CardTitle>
          <CardDescription>Workspace identity and your current access.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {hasWorkspacePermission(access.role, "workspace:manage") ? (
            <RenameWorkspace key={workspace.name} organizationId={access.organizationId} name={workspace.name} />
          ) : <p className="font-medium">{workspace.name}</p>}
          <dl className="grid gap-3 sm:grid-cols-4">
            <div className="sm:col-span-2"><dt className="text-sm text-muted-foreground">Workspace slug</dt>
              <dd className="break-all font-medium">{workspace.slug}</dd></div>
            <div><dt className="text-sm text-muted-foreground">Your role</dt>
              <dd><Badge variant="secondary">{roleLabels[access.role]}</Badge></dd></div>
            <div><dt className="text-sm text-muted-foreground">Invitation lifetime</dt>
              <dd className="font-medium">{access.policy.invitationHours} hours</dd></div>
          </dl>
        </CardContent>
      </Card>
      <NotificationSettings key={access.organizationId} organizationId={access.organizationId}
        publicKey={vapid()?.publicKey} />
      {access.role === "owner" && <Card>
        <CardHeader>
          <CardTitle><h2>Workspace controls</h2></CardTitle>
          <CardDescription>Only owners can change these controls. They apply to {workspace.name}.</CardDescription>
        </CardHeader>
        <CardContent>
          <WorkspaceControls key={access.organizationId + JSON.stringify(access.policy)}
            organizationId={access.organizationId} initial={access.policy} />
        </CardContent>
      </Card>}
      {access.role === "owner" && <Card>
        <CardHeader>
          <CardTitle><h2>Role permissions</h2></CardTitle>
          <CardDescription>Only owners can change workspace controls or manage other owners and admins.</CardDescription>
        </CardHeader>
        <CardContent className="@container">
          <dl className="grid divide-y @min-[42rem]:hidden">
            {permissionRows.map(([label, permission]) => {
              const granted = workspaceRoles.filter(role => canAccess(role, permission, access.policy));
              return <div key={permission} className="grid gap-1 py-3">
                <dt className="font-medium">{label}</dt>
                <dd className="text-muted-foreground">
                  {granted.length ? granted.map(role => roleLabels[role]).join(", ") : "Disabled for everyone"}
                </dd>
              </div>;
            })}
          </dl>
          <Table aria-label="Workspace role permissions" className="hidden @min-[42rem]:table">
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Permission</TableHead>
                {workspaceRoles.map((role) => <TableHead scope="col" key={role}>{roleLabels[role]}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {permissionRows.map(([label, permission]) => (
                <TableRow key={permission}>
                  <TableCell className="whitespace-normal font-medium">{label}</TableCell>
                  {workspaceRoles.map((role) => (
                    <TableCell key={role}>{canAccess(role, permission, access.policy) ? "Allowed" : "Restricted"}</TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>}
    </div>
  );
}

export default function SettingsPage() {
  return (
    <>
      <header className="page-heading">
        <h1 tabIndex={-1} data-page-path="/settings">Settings</h1>
        <p>Workspace details, access and sharing.</p>
      </header>
      <Suspense fallback={<Loading />}><SettingsContent /></Suspense>
    </>
  );
}
