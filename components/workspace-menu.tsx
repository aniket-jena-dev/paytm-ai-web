"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Building2, ChevronDown, LogOut, Moon, Sun } from "lucide-react";
import { DropdownMenu, Popover } from "radix-ui";
import { authClient } from "@/lib/auth-client";

export type Workspace = { id: string; name: string };

export function WorkspaceMenu({ name, workspaces, activeId }: {
  name: string;
  workspaces: Workspace[];
  activeId?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [pending, startTransition] = useTransition();
  const active = workspaces.find((workspace) => workspace.id === activeId);

  function run(action: () => Promise<void>) {
    setError("");
    setFeedback("");
    startTransition(async () => {
      try { await action(); }
      catch { setError("The request failed. Try again."); }
    });
  }

  function switchWorkspace(id: string) {
    run(async () => {
      const result = await authClient.organization.setActive({ organizationId: id });
      if (result.error) {
        setError(result.error.message ?? "Could not switch workspace.");
        return;
      }
      setOpen(false);
      router.refresh();
      setFeedback("Workspace switched.");
    });
  }

  function createWorkspace(form: FormData) {
    run(async () => {
      const value = String(form.get("name") ?? "").trim();
      if (!value) { setError("Enter a workspace name."); return; }
      const prefix = value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const result = await authClient.organization.create({
        name: value,
        slug: (prefix || "workspace") + "-" + crypto.randomUUID().slice(0, 8),
      });
      if (result.error) {
        setError(result.error.message ?? "Could not create workspace.");
        return;
      }
      setOpen(false);
      router.refresh();
      setFeedback("Workspace created.");
    });
  }

  function toggleTheme() {
    const root = document.documentElement;
    const dark = root.dataset.theme === "dark" ||
      (!root.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
    root.dataset.theme = dark ? "light" : "dark";
    try { localStorage.setItem("pai-theme", root.dataset.theme); } catch {}
  }

  return (
    <div className="workspace-controls">
      <Popover.Root open={open} onOpenChange={(value) => { setOpen(value); setError(""); }}>
        <Popover.Trigger aria-label="Switch workspace" className="workspace-trigger">
          <Building2 size={16} /><span>{active?.name ?? "Select workspace"}</span><ChevronDown size={14} />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content className="app-menu workspace-popover" align="end" sideOffset={8} aria-label="Workspaces">
            {workspaces.length > 0 && (
              <label>Active workspace
                <select value={activeId ?? ""} disabled={pending} onChange={(event) => switchWorkspace(event.target.value)}>
                  <option value="" disabled>Select workspace</option>
                  {workspaces.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>
            )}
            <form action={createWorkspace}>
              <label>New workspace<input name="name" maxLength={80} required /></label>
              <button className="primary-button" disabled={pending}>Create workspace</button>
            </form>
            {error && <p className="auth-error" role="alert">{error}</p>}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>

      <button className="icon-button theme-toggle" aria-label="Toggle color theme" onClick={toggleTheme}>
        <Moon className="theme-moon" size={18} /><Sun className="theme-sun" size={18} />
      </button>

      <DropdownMenu.Root>
        <DropdownMenu.Trigger className="user-avatar" aria-label="Account menu">{name.trim().slice(0, 1).toUpperCase()}</DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content className="app-menu" align="end" sideOffset={8}>
            <DropdownMenu.Label className="app-menu-label">{name}</DropdownMenu.Label>
            <DropdownMenu.Item className="app-menu-item" disabled={pending} onSelect={() => run(async () => {
              const result = await authClient.signOut();
              if (result.error) { setError("Could not sign out. Try again."); return; }
              router.replace("/login");
              router.refresh();
            })}><LogOut size={16} /> Sign out</DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      {!open && error && <p className="status-toast auth-error" role="alert">{error}</p>}
      {feedback && <p className="status-toast" role="status" onAnimationEnd={() => setFeedback("")}>{feedback}</p>}
    </div>
  );
}
