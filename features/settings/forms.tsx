"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CopyIcon as Copy } from "@phosphor-icons/react/dist/ssr/Copy";
import { EnvelopeIcon as Mail } from "@phosphor-icons/react/dist/ssr/Envelope";
import { UserPlusIcon as UserPlus } from "@phosphor-icons/react/dist/ssr/UserPlus";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/disclosure";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { canManageWorkspaceMember, manageableRoles, roleLabels, type WorkspaceRole } from "@/lib/workspace-permissions";
import { editWorkspace } from "./actions";
import { inviteRoles, type SettingsCommand } from "./validation";

export function useSettingsMutation() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [errorTarget, target] = useState<string>();
  const [pending, startTransition] = useTransition();

  function submit(command: SettingsCommand, onSaved?: () => void) {
    setError("");
    target("invitationId" in command ? command.invitationId : command.operation === "invite" ? "invite" : undefined);
    startTransition(async () => {
      try {
        const result = await editWorkspace(command);
        if (result.error) { setError(result.error); return; }
        toast.success(result.message);
        onSaved?.();
        router.refresh();
      } catch {
        setError("The workspace change could not be saved. Try again.");
      }
    });
  }

  return { error, errorTarget, pending, submit };
}

export function RenameWorkspace({ organizationId, name }: { organizationId: string; name: string }) {
  const { error, pending, submit } = useSettingsMutation();

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    submit({ operation: "rename", organizationId, name: String(values.get("name") ?? "") });
  }

  return (
    <form onSubmit={save}>
      <FieldGroup className="gap-3">
        <Field data-invalid={!!error}>
          <FieldLabel htmlFor="workspace-name">Workspace name</FieldLabel>
          <Input id="workspace-name" name="name" defaultValue={name} maxLength={80}
            minLength={2} required disabled={pending} aria-invalid={!!error} />
        </Field>
        {error && <Alert variant="destructive" role="alert"><AlertDescription>{error}</AlertDescription></Alert>}
        <Button className="self-start" disabled={pending}>
          {pending && <Spinner data-icon="inline-start" />} Save changes
        </Button>
      </FieldGroup>
    </form>
  );
}

type TeamMember = { id: string; userId: string; name: string; email: string; role: WorkspaceRole };
type PendingInvite = { id: string; email: string; role: WorkspaceRole | null; expiry: string; url?: string;
  failureCode: string | null; emailStatus: "sent" | "retry" | "queued" | "ready" };

function RoleSelect({ id, name, initial, roles, pending }: {
  id?: string; name: string; initial: WorkspaceRole; roles: readonly WorkspaceRole[]; pending: boolean;
}) {
  return (
    <Select name={name} key={initial} defaultValue={initial} disabled={pending} required>
      <SelectTrigger id={id} aria-label={id ? undefined : "Workspace role"} className="mobile-tap w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper">
        <SelectGroup>
          {roles.map((role) => <SelectItem value={role} key={role}>{roleLabels[role]}</SelectItem>)}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

export function TeamSettings({ organizationId, userId, role, members, invitations, invitationHours, emailEnabled, search, pagination }: {
  search: React.ReactNode; pagination: React.ReactNode;
  organizationId: string; userId: string; role: WorkspaceRole;
  members: TeamMember[]; invitations: PendingInvite[];
  invitationHours: number; emailEnabled: boolean;
}) {
  const [confirmRemoval, setConfirmRemoval] = useState<string | null>(null);
  const inviteInput = useRef<HTMLInputElement>(null);
  const { error, errorTarget, pending, submit } = useSettingsMutation();
  const router = useRouter();
  const queued = invitations.filter(i => i.emailStatus === "queued").map(i => i.id).join(",");
  useEffect(() => {
    if (!queued) return;
    const timers = [2000, 6000, 15000, 30000, 60000].map(ms => window.setTimeout(() => {
      if (!document.hidden) router.refresh();
    }, ms));
    return () => timers.forEach(timer => clearTimeout(timer));
  }, [queued, router]);
  const roles = manageableRoles(role);

  function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const chosenRole = inviteRoles.find((option) => option === values.get("role"));
    if (!chosenRole) return;
    submit({
      operation: "invite", organizationId, role: chosenRole, email: String(values.get("email") ?? ""),
    }, () => { if (inviteInput.current) inviteInput.current.value = ""; });
  }

  function update(event: FormEvent<HTMLFormElement>, memberId: string) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const chosenRole = roles.find((option) => option === values.get("role"));
    if (chosenRole) submit({ operation: "role", organizationId, memberId, role: chosenRole });
  }

  async function copyInvite(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Invitation link copied.");
    } catch {
      toast.error("Could not copy the link. Select it in the invitation field.");
    }
  }

  return (
    <>
      <Card id="team">
        <CardHeader>
          <CardTitle><h2>Team members</h2></CardTitle>
        </CardHeader>
        <CardContent className="grid min-w-0 gap-4">
          {search}
          {!members.length && <p>No matching members. Clear the filters or return to the previous page.</p>}
          {error && !errorTarget && <Alert variant="destructive" role="alert"><AlertDescription>{error}</AlertDescription></Alert>}
          <ul className="divide-y">
            {members.map((person) => {
              const canEdit = canManageWorkspaceMember({ userId, role }, person);
              return (
                <li className="grid gap-3 py-3 first:pt-0 last:pb-0 sm:flex sm:flex-wrap sm:items-center sm:justify-between" key={person.id}>
                  <div className="min-w-0">
                    <p className="font-medium [overflow-wrap:anywhere]">{person.name}{person.userId === userId && " (you)"}</p>
                    <p className="break-all text-sm text-muted-foreground">{person.email}</p>
                  </div>
                  {canEdit && confirmRemoval !== person.id ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <form className="flex items-center gap-2" onSubmit={(event) => update(event, person.id)}>
                        <Field orientation="horizontal">
                          <FieldLabel htmlFor={`member-role-${person.id}`} className="sr-only">
                            Role for {person.email}
                          </FieldLabel>
                          <RoleSelect id={`member-role-${person.id}`} name="role" initial={person.role}
                            roles={roles} pending={pending} />
                        </Field>
                        <Button type="submit" size="sm" variant="outline" disabled={pending}>Update role</Button>
                      </form>
                      <Button type="button" size="sm" variant="ghost" disabled={pending}
                        onClick={() => setConfirmRemoval(person.id)}>Remove</Button>
                    </div>
                  ) : canEdit ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="break-all text-sm">Remove workspace access for {person.email}?</p>
                      <Button type="button" size="sm" variant="destructive" disabled={pending}
                        onClick={() => submit({ operation: "remove", organizationId, memberId: person.id }, () => setConfirmRemoval(null))}>
                        Confirm removal
                      </Button>
                      <Button type="button" size="sm" variant="outline" disabled={pending}
                        onClick={() => setConfirmRemoval(null)}>Cancel</Button>
                    </div>
                  ) : <Badge variant="secondary">{roleLabels[person.role]}</Badge>}
                </li>
              );
            })}
          </ul>
          {pagination}
        </CardContent>
      </Card>

      <Card id="invitations">
        <CardHeader>
          <CardTitle><h2>Workspace invitations</h2></CardTitle>
          <CardDescription>New links expire after {invitationHours} hours. {emailEnabled ? "Choose Send email after creating an invitation." : "Copy the private link and share it with the invitee."}</CardDescription>
        </CardHeader>
        <CardContent className="grid min-w-0 gap-5">
          <Disclosure label="Which role should I choose?">
            <ul className="mt-2 grid gap-1">
              {roles.includes("admin") && <li><strong>Admin</strong> manages agents, settings, members and viewers.</li>}
              <li><strong>Member</strong> imports contacts, manages campaigns and reviews recordings and transcripts.</li>
              <li><strong>Viewer</strong> can read workspace data and call results without access to recordings or transcripts.</li>
            </ul>
          </Disclosure>
          {error && errorTarget === "invite" && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
          <form onSubmit={invite}>
            <FieldGroup className="grid items-end gap-3 sm:grid-cols-[1fr_minmax(8rem,auto)_auto]">
              <Field>
                <FieldLabel htmlFor="invite-email">Invitee email</FieldLabel>
                <Input ref={inviteInput} id="invite-email" className="mobile-tap" name="email" type="email" maxLength={254}
                  disabled={pending} required />
              </Field>
              <Field>
                <FieldLabel htmlFor="invite-role">Role</FieldLabel>
                <RoleSelect id="invite-role" name="role" initial="member" pending={pending}
                  roles={inviteRoles.filter((role) => roles.includes(role))} />
              </Field>
              <Button disabled={pending}><UserPlus weight="duotone" aria-hidden="true" data-icon="inline-start" /> Create invitation</Button>
            </FieldGroup>
          </form>

          {invitations.length === 0 ? (
            <p className="text-sm text-muted-foreground">No pending invitations.</p>
          ) : (
            <ul className="divide-y">
              {invitations.map(({ id, email, role: invitedRole, expiry, url, emailStatus, failureCode }) => (
                <li className="grid gap-2 py-3 first:pt-0 last:pb-0" key={id}>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="break-all font-medium">{email}</p>
                    {invitedRole && <Badge variant="secondary">{roleLabels[invitedRole]}</Badge>}
                    <p className="text-sm text-muted-foreground">Expires {expiry}</p>
                    {emailStatus === "queued" && <Button type="button" size="sm" variant="outline" onClick={() => router.refresh()}>Queued · Check status</Button>}
                    {emailStatus === "sent" && <Badge variant="secondary">Provider accepted · Delivery unconfirmed</Badge>}
                  </div>
                  {error && errorTarget === id && <Alert role="alert" variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
                  {emailStatus === "retry" && <p role="status" className="text-sm text-destructive">
                    {failureCode === "test_sender" ? "Resend rejected this invitation. The test sender can only email the account owner. Configure a verified sender or share the link privately."
                      : failureCode === "sender" ? "The provider rejected the sender. Check the verified domain and sending key."
                      : "Email acceptance unconfirmed. Check the recipient and verified sender before retrying, or share the link privately."}
                  </p>}
                  {url && (
                    <div className="flex flex-wrap gap-2">
                      <Input className="min-w-40 flex-1" name="invitation-link" readOnly value={url}
                        aria-label={`Invitation link for ${email}`} onFocus={(event) => event.target.select()} />
                      <Button type="button" variant="outline" onClick={() => void copyInvite(url)}>
                        <Copy weight="duotone" aria-hidden="true" data-icon="inline-start" /> Copy link
                      </Button>
                      {emailEnabled && (emailStatus === "ready" || emailStatus === "retry") && (
                        <Button type="button" variant="outline" disabled={pending}
                          onClick={() => submit({ operation: "email", organizationId, invitationId: id })}>
                          <Mail weight="duotone" aria-hidden="true" data-icon="inline-start" /> {emailStatus === "retry" ? "Retry email" : "Send email"}
                        </Button>
                      )}
                      <Button type="button" variant="ghost" disabled={pending}
                        onClick={() => submit({ operation: "revoke", organizationId, invitationId: id })}>Revoke</Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}
