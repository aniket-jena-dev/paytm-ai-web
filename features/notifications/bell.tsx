"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BellIcon } from "@phosphor-icons/react/dist/ssr/Bell";
import { CheckIcon } from "@phosphor-icons/react/dist/ssr/Check";
import { FileArrowUpIcon } from "@phosphor-icons/react/dist/ssr/FileArrowUp";
import { MegaphoneIcon } from "@phosphor-icons/react/dist/ssr/Megaphone";
import { PhoneIcon } from "@phosphor-icons/react/dist/ssr/Phone";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Popover, PopoverContent, PopoverHeader, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { workspaceTime } from "@/lib/directory";
import { cn } from "@/lib/utils";
import { request } from "./client";
import type { InboxItem } from "./events";

const icons = { calls: PhoneIcon, campaigns: MegaphoneIcon, imports: FileArrowUpIcon, test: BellIcon };
const changed = "pai:notifications";

async function dismiss(organizationId: string, id?: string) {
  const registration = await navigator.serviceWorker?.getRegistration("/");
  const alerts = await registration?.getNotifications?.();
  for (const alert of alerts ?? []) {
    if (alert.data?.organizationId === organizationId && (!id || alert.data.notificationId === id)) alert.close();
  }
}

export function NotificationBell({ organizationId }: { organizationId: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<InboxItem[]>();
  const channel = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    let latest = 0;
    async function refresh() {
      if (document.hidden) return;
      const current = ++latest;
      try {
        const data = await request<{ unread: number; items?: InboxItem[] }>(organizationId, {
          action: open ? "inbox" : "unread",
        });
        if (current !== latest) return;
        setFailed(false);
        setUnread(data.unread);
        if (data.items) setItems(data.items);
      } catch {
        if (current !== latest) return;
        setItems(undefined);
        setUnread(0);
        setFailed(true);
      }
    }
    function onMessage({ data }: MessageEvent) {
      if (data === changed) void refresh();
    }
    if ("BroadcastChannel" in window) {
      channel.current = new BroadcastChannel(changed);
      channel.current.onmessage = onMessage;
    }
    navigator.serviceWorker?.addEventListener("message", onMessage);
    window.addEventListener(changed, refresh);
    document.addEventListener("visibilitychange", refresh);
    const timer = window.setInterval(refresh, 60_000);
    void refresh();
    return () => {
      latest++;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener(changed, refresh);
      navigator.serviceWorker?.removeEventListener("message", onMessage);
      channel.current?.close();
      channel.current = null;
    };
  }, [open, organizationId]);

  async function markRead(id?: string) {
    setBusy(true);
    try {
      await request(organizationId, id ? { action: "read", id } : { action: "readAll" });
      window.dispatchEvent(new Event(changed));
      channel.current?.postMessage(changed);
      void dismiss(organizationId, id).catch(() => { /* Some browsers cannot close system notifications. */ });
    } catch { toast.error("Could not mark notifications as read. Try again."); }
    finally { setBusy(false); }
  }

  return <Popover open={open} onOpenChange={value => { setOpen(value); if (!value) setItems(undefined); }}>
    <PopoverTrigger asChild>
      <Button variant="ghost" size="icon" className="mobile-tap relative" aria-label={`Notifications, ${unread} unread`}>
        <BellIcon weight={unread ? "fill" : "regular"} aria-hidden="true" />
        {unread > 0 && <Badge aria-hidden="true" className="absolute -end-1 -top-1 min-w-5 px-1">
          {unread > 99 ? "99+" : unread}
        </Badge>}
      </Button>
    </PopoverTrigger>
    <PopoverContent align="end" aria-label="Notifications" collisionPadding={12} sideOffset={8}
      className="max-h-[var(--radix-popover-content-available-height)] w-[min(23rem,calc(100vw-1.5rem))] gap-0 p-0">
      <PopoverHeader className="flex-row items-center justify-between gap-2 px-4 py-3">
        <PopoverTitle>Notifications</PopoverTitle>
        {unread > 0 && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void markRead()}>Mark all as read</Button>}
      </PopoverHeader>
      <Separator />
      <div className="max-h-[min(55dvh,24rem)] overflow-y-auto overscroll-contain">
        {failed ? <div role="alert" className="flex flex-wrap items-center justify-between gap-2 p-4">
          Couldn’t load notifications.
          <Button size="sm" variant="outline" onClick={() => window.dispatchEvent(new Event(changed))}>Retry</Button>
        </div> : !items ? <div role="status" aria-label="Loading notifications" className="grid gap-2 p-4">
          <Skeleton className="h-12" /><Skeleton className="h-12" />
        </div> : !items.length ? <Empty className="px-5 py-8">
          <EmptyHeader>
            <EmptyTitle>No notifications yet</EmptyTitle>
            <EmptyDescription>Call results, campaign dry runs and contact imports will appear here.</EmptyDescription>
          </EmptyHeader>
        </Empty> : <ul className="divide-y">
          {items.map(item => {
            const Icon = icons[item.category];
            return <li key={item.id} className="flex items-center gap-1 px-2 py-1">
              <Link href={item.path} prefetch={false} onClick={() => {
                if (item.unread) void markRead(item.id);
                setOpen(false);
                setItems(undefined);
              }} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-2 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
                <Icon aria-hidden="true" weight="duotone" className={cn("size-5 shrink-0", item.unread ? "text-accent-foreground" : "text-muted-foreground")} />
                <span className="grid gap-0.5">
                  <span className={cn(item.unread && "font-semibold")}>
                    {item.unread && <span className="sr-only">Unread. </span>}{item.title}
                  </span>
                  <time className="text-xs text-muted-foreground" dateTime={item.createdAt}>{workspaceTime.format(new Date(item.createdAt))} IST</time>
                </span>
              </Link>
              {item.unread && <Button variant="ghost" size="icon-sm" className="mobile-tap" disabled={busy}
                title="Mark as read" aria-label={`Mark ${item.title} as read`} onClick={() => void markRead(item.id)}>
                <CheckIcon aria-hidden="true" />
              </Button>}
            </li>;
          })}
        </ul>}
      </div>
      <Separator />
      <Button variant="link" asChild>
        <Link href="/settings#notifications" prefetch={false} onClick={() => setOpen(false)}>Browser notification settings</Link>
      </Button>
    </PopoverContent>
  </Popover>;
}
