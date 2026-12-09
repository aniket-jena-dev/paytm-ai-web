import { Suspense } from "react";
import { Settings2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { WorkspaceEmpty } from "@/components/workspace-empty";
import { buildInvitationLink, readWorkspaceSettings } from "@/features/settings/data";
import { RenameWorkspace, TeamSettings } from "@/features/settings/forms";
import { getAuthorizedWorkspace } from "@/lib/authorization";
import { hasWorkspacePermission, manageableRoles, roleLabels, workspaceRoles, type WorkspacePermission } from "@/lib/workspace-permissions";
import Loading from "../loading";

const permissionRows = [
  ["View workspace data", "workspace:view"],
  ["Import contacts", "contacts:import"],
  ["Manage campaign drafts", "campaigns:manage"],
  ["Manage and test voice agents", "voice:manage"],
  ["Change workspace settings", "workspace:manage"],
  ["Manage team access", "team:manage"],
] as const satisfies readonly [string, WorkspacePermission][];

const expiryFormatter = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

async function SettingsContent() {
  const access = await getAuthorizedWorkspace("workspace:view");
  if (!access) return <WorkspaceEmpty icon={<Settings2 />} title="Choose a workspace"
    description="Select a workspace to view settings and your access." />;

  const canManageTeam = hasWorkspacePermission(access.role, "team:manage");
  const { workspace, members, invitations } = await readWorkspaceSettings(access.organizationId, canManageTeam);
  if (!workspace) return <WorkspaceEmpty icon={<Settings2 />} title="Workspace unavailable"
    description="Switch to another workspace to continue." />;

  const roles = manageableRoles(access.role);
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
          <dl className="grid gap-3 sm:grid-cols-2">
            <div><dt className="text-sm text-muted-foreground">Workspace slug</dt>
              <dd className="break-all font-medium">{workspace.slug}</dd></div>
            <div><dt className="text-sm text-muted-foreground">Your role</dt>
              <dd><Badge variant="secondary">{roleLabels[access.role]}</Badge></dd></div>
          </dl>
        </CardContent>
      </Card>
      {canManageTeam && (
        <TeamSettings key={access.organizationId} organizationId={access.organizationId} userId={access.user.id}
          role={access.role} members={members} invitations={invitations.map((invite) => ({
            id: invite.id, role: invite.role, email: invite.email, expiry: expiryFormatter.format(invite.expiresAt),
            url: invite.role && roles.includes(invite.role) ? buildInvitationLink(invite.id) : undefined,
          }))} />
      )}
      <Card>
        <CardHeader>
          <CardTitle><h2>Role permissions</h2></CardTitle>
          <CardDescription>Admins manage members and viewers. Only owners can manage owner and admin access.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table aria-label="Workspace role permissions">
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Permission</TableHead>
                {workspaceRoles.map((role) => <TableHead scope="col" key={role}>{roleLabels[role]}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {permissionRows.map(([label, permission]) => (
                <TableRow key={permission}>
                  <TableCell className="font-medium">{label}</TableCell>
                  {workspaceRoles.map((role) => (
                    <TableCell key={role}>{hasWorkspacePermission(role, permission) ? "Allowed" : "Restricted"}</TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <>
      <header className="page-heading">
        <h1 tabIndex={-1} data-page-path="/settings">Settings</h1>
        <p>Manage workspace details, invitations, and access.</p>
      </header>
      <Suspense fallback={<Loading />}><SettingsContent /></Suspense>
    </>
  );
}
