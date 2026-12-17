export const categories = {
  calls: "Call results",
  campaigns: "Campaign dry runs",
  imports: "Contact imports",
} as const;

export type Category = keyof typeof categories;
export type Preferences = Record<Category, boolean>;

type Result = "completed" | "failed" | "cancelled";
export type WorkspaceEvent =
  | { category: "calls"; id: string; kind: "browser" | "ivr" | "simulation"; result: Result }
  | { category: "campaigns"; id: string; result: "started" | "paused" | "resumed" | "completed"; version: number }
  | { category: "imports"; id: string };

export type InboxEvent = WorkspaceEvent | { category: "test"; id: string };

export function notification(event: InboxEvent) {
  const tag = event.category + "-" + event.id + (event.category === "campaigns" ? "-" + event.version : "");
  switch (event.category) {
    case "test":
      return { ...testNotification, tag };
    case "calls": {
      const kind = { browser: "Browser test", ivr: "IVR test", simulation: "Simulated call" }[event.kind];
      return { tag, title: kind + " " + event.result, body: "Open PAI to review the result.", path: "/calls/" + event.id };
    }
    case "campaigns":
      return { tag, title: "Campaign dry run " + event.result, body: "Open PAI to review the audience check.", path: "/campaigns/" + event.id };
    case "imports":
      return { tag, title: "Contact import complete", body: "View the imported contacts in PAI.", path: "/leads?batch=" + event.id };
  }
}

export const testNotification = {
  tag: "pai-test", title: "Test notification", body: "Review your browser notifications in PAI.", path: "/settings#notifications",
};

export type InboxItem = {
  id: string; category: InboxEvent["category"]; title: string; path: string; createdAt: string; unread: boolean;
};
