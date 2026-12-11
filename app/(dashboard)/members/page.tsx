import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TeamSettings } from "@/features/settings/forms";
import { buildInvitationLink, readWorkspaceTeam } from "@/features/settings/data";
import { isInviteEmailConfigured } from "@/features/settings/invite-email-queue";
import { getAuthorizedWorkspace } from "@/lib/authorization";
import { manageableRoles } from "@/lib/workspace-permissions";
import Loading from "../loading";

const expiryFormatter = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

async function MembersContent() {
  const access = await getAuthorizedWorkspace("team:manage");
  if (!access) notFound();
  const { members, invitations } = await readWorkspaceTeam(access.organizationId);
  const roles = manageableRoles(access.role);

  return (
    <div className="grid gap-4">
      <header className="page-heading">
        <h1 tabIndex={-1} data-page-path="/members">Members</h1>
        <p>Manage access and invitations for this workspace.</p>
      </header>
      <TeamSettings key={access.organizationId} organizationId={access.organizationId} userId={access.user.id}
        role={access.role} members={members} emailEnabled={isInviteEmailConfigured()}
        invitations={invitations.filter((invite) => invite.role && roles.includes(invite.role))
          .map((invite) => ({ id: invite.id, role: invite.role, email: invite.email,
            expiry: expiryFormatter.format(invite.expiresAt), url: buildInvitationLink(invite.id), emailStatus: invite.emailStatus }))} />
    </div>
  );
}

export default function MembersPage() {
  return <Suspense fallback={<Loading />}><MembersContent /></Suspense>;
}
