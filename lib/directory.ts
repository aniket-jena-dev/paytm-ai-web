export type DirectoryProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };
export const pageSize = 25;

export function directoryQuery(params: Awaited<DirectoryProps["searchParams"]>) {
  const page = Number(params.page);
  return {
    page: Number.isInteger(page) && page > 0 && page <= 1000000 ? page : 1,
    q: typeof params.q === "string" ? params.q.trim().slice(0, 100).replaceAll("\0", "") : "",
    choice(name: string, options: Record<string, string>) {
      const value = params[name];
      return typeof value === "string" && Object.hasOwn(options, value) ? value : "";
    },
  };
}

export const workspaceTime = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata",
});

// Return paths are always local. Only directory parameters survive detail navigation.
export function listQuery(path: "calls" | "leads", params: Awaited<DirectoryProps["searchParams"]>) {
  const keys = path === "calls" ? ["q", "page", "agent", "status", "kind"] :
    ["q", "page", "sort", "stage", "product", "source", "voice", "batch", "campaign", "from", "to"];
  const query = new URLSearchParams();
  for (const key of keys) {
    const value = params[key];
    if (typeof value === "string" && value && value.length <= 160) query.set(key, value);
  }
  return query.size ? "?" + query : "";
}

export function durationLabel(seconds: number) {
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
