"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { BuildingsIcon as Building2 } from "@phosphor-icons/react/dist/ssr/Buildings";
import { CaretDownIcon as ChevronDown } from "@phosphor-icons/react/dist/ssr/CaretDown";
import { WarningCircleIcon as CircleAlert } from "@phosphor-icons/react/dist/ssr/WarningCircle";
import { SignOutIcon as LogOut } from "@phosphor-icons/react/dist/ssr/SignOut";
import { MoonIcon as Moon } from "@phosphor-icons/react/dist/ssr/Moon";
import { SunIcon as Sun } from "@phosphor-icons/react/dist/ssr/Sun";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth-client";
import { NotificationBell } from "@/features/notifications/bell";

export type Workspace = { id: string; name: string };

export function WorkspaceMenu({ name, workspaces, activeId }: {
  name: string;
  workspaces: Workspace[];
  activeId?: string;
}) {
  const id = useId();
  const channel = useRef<BroadcastChannel | null>(null);
  const { resolvedTheme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const active = workspaces.find((workspace) => workspace.id === activeId);

  // A workspace or identity change invalidates every cached route and any
  // in-memory recordings. Also invalidate other tabs sharing this session.
  useEffect(() => {
    function restore(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload();
    }
    window.addEventListener("pageshow", restore);
    if ("BroadcastChannel" in window) {
      const updates = new BroadcastChannel("pai:session");
      updates.onmessage = ({ data }) => {
        if (data === "logout") window.location.replace("/login");
        if (data === "workspace") window.location.replace("/overview");
      };
      channel.current = updates;
    }
    return () => {
      window.removeEventListener("pageshow", restore);
      channel.current?.close();
      channel.current = null;
    };
  }, []);

  function run(action: () => Promise<void>) {
    setError("");
    startTransition(async () => {
      try { await action(); }
      catch {
        if (open) setError("The request failed. Try again.");
        else toast.error("The request failed. Try again.");
      }
    });
  }

  function finishWorkspaceChange() {
    setOpen(false);
    channel.current?.postMessage("workspace");
    window.location.replace("/overview");
  }

  function switchWorkspace(id: string) {
    run(async () => {
      const result = await authClient.organization.setActive({ organizationId: id });
      if (result.error) {
        setError(result.error.message ?? "Could not switch workspace.");
        return;
      }
      finishWorkspaceChange();
    });
  }

  function createWorkspace(form: FormData) {
    run(async () => {
      const value = String(form.get("name") ?? "").trim();
      if (!value) {
        setError("Enter a workspace name.");
        return;
      }
      const prefix = value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const result = await authClient.organization.create({
        name: value,
        slug: (prefix || "workspace") + "-" + crypto.randomUUID().slice(0, 8),
      });
      if (result.error) {
        setError(result.error.message ?? "Could not create workspace.");
        return;
      }
      finishWorkspaceChange();
    });
  }

  function signOut() {
    run(async () => {
      const result = await authClient.signOut();
      if (result.error) {
        toast.error("Could not sign out. Try again.");
        return;
      }
      channel.current?.postMessage("logout");
      window.location.replace("/login");
    });
  }

  return (
    <div className="workspace-actions ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
      <Popover open={open} onOpenChange={(value) => { setOpen(value); setError(""); }}>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" aria-label={active ? "Switch workspace: " + active.name : "Switch workspace"} className="mobile-tap min-w-0 shrink">
            <Building2 weight="duotone" aria-hidden="true" data-icon="inline-start" />
            <span className="hidden max-w-44 truncate sm:block">{active?.name ?? "Select workspace"}</span>
            <ChevronDown weight="bold" aria-hidden="true" data-icon="inline-end" className="hidden sm:block" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-72 max-w-[calc(100vw-1rem)]" align="end" sideOffset={8} aria-label="Workspaces">
          {workspaces.length > 0 && (
            <>
              <Field>
                <FieldLabel htmlFor={id + "-active"}>Active workspace</FieldLabel>
                <Select value={activeId ?? ""} onValueChange={switchWorkspace} disabled={pending}>
                  <SelectTrigger id={id + "-active"} className="w-full">
                    <SelectValue placeholder="Select workspace" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {workspaces.map(({ id, name }) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">Save any drafts before changing workspaces. All open PAI tabs will return to Overview.</p>
              </Field>
              <Separator className="my-4" />
            </>
          )}
          <form action={createWorkspace}>
            <FieldGroup className="gap-3">
              <Field>
                <FieldLabel htmlFor={id + "-name"}>New workspace</FieldLabel>
                <Input id={id + "-name"} name="name" maxLength={80} required disabled={pending} />
              </Field>
              {error && (
                <Alert variant="destructive"><CircleAlert weight="duotone" aria-hidden="true" /><AlertDescription>{error}</AlertDescription></Alert>
              )}
              <Button disabled={pending}>
                {pending && <Spinner data-icon="inline-start" />}Create workspace
              </Button>
            </FieldGroup>
          </form>
        </PopoverContent>
      </Popover>

      {activeId && <NotificationBell key={activeId} organizationId={activeId} />}
      <Button className="mobile-tap" variant="ghost" size="icon-sm" aria-label="Toggle color theme"
        onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
        <Moon weight="duotone" aria-hidden="true" className="theme-moon" /><Sun weight="duotone" aria-hidden="true" className="theme-sun" />
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button className="mobile-tap" variant="ghost" size="icon" aria-label="Account menu">
            <Avatar className="size-8"><AvatarFallback>{name.trim().slice(0, 1).toUpperCase()}</AvatarFallback></Avatar>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={8}>
          <DropdownMenuLabel>{name}</DropdownMenuLabel>
          <DropdownMenuGroup>
            <DropdownMenuItem disabled={pending} onSelect={signOut}><LogOut weight="duotone" aria-hidden="true" /> Sign out</DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
