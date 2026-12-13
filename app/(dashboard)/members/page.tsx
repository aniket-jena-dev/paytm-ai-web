import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TeamSettings } from "@/features/settings/forms";
import { buildInvitationLink, readWorkspaceTeam } from "@/features/settings/data";
import { isInviteEmailConfigured } from "@/features/settings/invite-email-queue";
import { getAuthorizedWorkspace } from "@/lib/authorization";
import { manageableRoles, roleLabels } from "@/lib/workspace-permissions";
import { directoryQuery, pageSize, type DirectoryProps } from "@/lib/directory";
import { DirectoryPages, DirectorySearch } from "@/components/directory-tools";
import { Button } from "@/components/ui/button";
import { UserPlusIcon as UserPlus } from "@phosphor-icons/react/dist/ssr/UserPlus";
import Loading from "../loading";

const expiryFormatter = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

async function MembersContent({ searchParams }: DirectoryProps) {
  const access = await getAuthorizedWorkspace("team:manage");
  if (!access) notFound();
  const { q, page, choice } = directoryQuery(await searchParams);
  const role = choice("role", roleLabels);
  const { members, invitations } = await readWorkspaceTeam(access.organizationId, q, role, page);
  const roles = manageableRoles(access.role);

  return (
    <div className="grid gap-4">
      <header className="page-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 tabIndex={-1} data-page-path="/members">Members</h1>
          <Button asChild className="mobile-tap"><a href="#invite-email"><UserPlus weight="duotone" aria-hidden="true" data-icon="inline-start" />Invite member</a></Button>
        </div>
        <p>Your role is {roleLabels[access.role]}. You can manage {access.role === "owner" ? "all other members" : "members and viewers"}.</p>
      </header>
      <TeamSettings key={access.organizationId} organizationId={access.organizationId} userId={access.user.id}
        role={access.role} invitationHours={access.policy.invitationHours} members={members.slice(0, pageSize)} emailEnabled={isInviteEmailConfigured()}
        search={<DirectorySearch path="/members" placeholder="Search members by name or email" values={{ q, role }}
          filters={[{ name: "role", label: "All roles", options: roleLabels }]} />}
        pagination={<DirectoryPages path="/members" values={{ q, role }} page={page} more={members.length > pageSize} label="Member pages" />}
        invitations={invitations.filter((invite) => invite.role && roles.includes(invite.role))
          .map((invite) => ({ id: invite.id, role: invite.role, email: invite.email,
            expiry: expiryFormatter.format(invite.expiresAt) + " IST", url: buildInvitationLink(invite.id), emailStatus: invite.emailStatus, failureCode: invite.failureCode }))} />
    </div>
  );
}

export default function MembersPage(props: DirectoryProps) {
  return <Suspense fallback={<Loading />}><MembersContent {...props} /></Suspense>;
}
