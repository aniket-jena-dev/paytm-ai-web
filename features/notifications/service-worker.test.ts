import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { notification } from "./events";

test("push and click refresh the inbox, mark only that alert and keep navigation local", async () => {
  const payload = { ...notification({ category: "imports", id: randomUUID() }),
    organizationId: randomUUID(), notificationId: randomUUID() };
  const handlers = new Map<string, (event: object) => void>();
  const requests: string[] = [];
  const updates: string[] = [];
  const opened: string[] = [];
  let data = {};
  const self = {
    addEventListener: handlers.set.bind(handlers),
    location: { origin: "https://pai.example" },
    registration: { showNotification: (_title: string, options: NotificationOptions) => { data = options.data; } },
    clients: {
      matchAll: async () => [{ postMessage: (message: string) => updates.push(message) }],
      openWindow: async (url: string) => opened.push(url),
    },
  };
  runInNewContext(readFileSync("public/push-sw.js", "utf8"), { self, URL,
    fetch: async (url: string, init: RequestInit) => {
      assert.equal(url, "/api/notifications");
      assert.equal(init.method, "POST");
      requests.push(String(init.body));
    },
  });
  function dispatch(type: string, event: object) {
    let pending: Promise<void> | undefined;
    handlers.get(type)?.({ ...event, waitUntil: (task: Promise<void>) => { pending = task; } });
    assert(pending);
    return pending;
  }
  await dispatch("push", { data: { json: () => payload } });
  await dispatch("notificationclick", { notification: { data, close() {} } });
  assert.deepEqual(updates, ["pai:notifications", "pai:notifications"]);
  assert.deepEqual(requests.map(value => JSON.parse(value)), [
    { action: "read", id: payload.notificationId, organizationId: payload.organizationId },
  ]);
  await dispatch("notificationclick", { notification: { data: { ...data, path: "//evil.example" }, close() {} } });
  assert.equal(requests.length, 1);
  assert.deepEqual(opened, ["https://pai.example" + payload.path, "https://pai.example/overview"]);
});
