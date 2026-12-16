// Only handle workspace alerts. Authenticated dashboard responses stay uncached.
self.addEventListener("push", event => {
  let payload;
  try { payload = event.data?.json(); } catch { return; }
  if (!payload?.title || !payload.body || !payload.tag) return;
  event.waitUntil(self.registration.showNotification(payload.title, {
    body: payload.body, tag: payload.tag, icon: "/icon.svg", data: { path: payload.path },
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const path = event.notification.data?.path;
  const safe = typeof path === "string" && /^(?:\/(?:calls|campaigns)\/[\da-f-]{36}|\/leads\?batch=[\da-f-]{36}|\/settings#notifications)$/i.test(path);
  const url = new URL(safe ? path : "/overview", self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(tabs => {
    const match = tabs.find(tab => tab.url === url);
    return match ? match.focus() : self.clients.openWindow(url);
  }));
});
