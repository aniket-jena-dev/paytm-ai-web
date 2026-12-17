// Only handle workspace alerts. Authenticated dashboard responses stay uncached.
async function refreshInbox() {
  const tabs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  for (const tab of tabs) tab.postMessage("pai:notifications");
}

self.addEventListener("push", event => {
  let payload;
  try { payload = event.data?.json(); } catch { return; }
  if (!payload?.title || !payload.body || !payload.tag) return;
  const { path, notificationId, organizationId } = payload;
  event.waitUntil(Promise.all([refreshInbox(), self.registration.showNotification(payload.title, {
    body: payload.body, tag: payload.tag, icon: "/icon.svg", data: { path, notificationId, organizationId },
  })]));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const { path, notificationId, organizationId } = event.notification.data ?? {};
  const safe = typeof path === "string" && /^(?:\/(?:calls|campaigns)\/[\da-f-]{36}|\/leads\?batch=[\da-f-]{36}|\/settings#notifications)$/i.test(path);
  const url = new URL(safe ? path : "/overview", self.location.origin).href;
  const open = self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(tabs => {
    const match = tabs.find(tab => tab.url === url);
    return match ? match.focus() : self.clients.openWindow(url);
  });
  const read = safe && notificationId && organizationId && fetch("/api/notifications", {
    method: "POST", headers: { "Content-Type": "application/json" }, redirect: "error",
    body: JSON.stringify({ action: "read", id: notificationId, organizationId }),
  }).then(refreshInbox).catch(() => { /* Offline clicks must still open the dashboard. */ });
  event.waitUntil(Promise.all([open, read]));
});
