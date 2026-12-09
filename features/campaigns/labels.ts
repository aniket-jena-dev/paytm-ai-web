import { type AudienceFilters, voiceLabels } from "../leads/filters";
import { campaignProducts } from "./contract";

const productLabels = {
  demat: "Demat",
  digital_gold: "Digital gold",
  digital_silver: "Digital silver",
  stocks: "Stocks",
  mutual_funds: "Mutual funds",
} satisfies Record<(typeof campaignProducts)[number], string>;

export const products = campaignProducts.map((value) => ({ value, label: productLabels[value] }));

export function formatProduct(product: string | null) {
  if (!product) return "Any product";
  const key = product.toLowerCase().replaceAll(" ", "_");
  return products.find(({ value }) => value === key)?.label ?? product;
}

export function formatCampaignStatus(status: string) {
  const previewLabels: Record<string, string> = { preview_running: "Dry run in progress", preview_paused: "Dry run paused", preview_completed: "Dry run complete" };
  return previewLabels[status] ?? status.slice(0, 1).toUpperCase() + status.slice(1).replaceAll("_", " ");
}

export function describeAudience(filters: AudienceFilters) {
  return [filters.q && "Search “" + filters.q + "”", filters.stage?.replaceAll("_", " "), filters.product,
    filters.source?.replaceAll("_", " "), filters.voice && voiceLabels[filters.voice], filters.batch && "Selected import batch",
    filters.campaign && "Selected attributed campaign", filters.from && "From " + filters.from, filters.to && "Through " + filters.to]
    .filter(Boolean).join(" · ") || "All workspace leads";
}

export function formatWindow(start: Date | null, end: Date | null) {
  const fmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
  if (!start && !end) return "Open window";
  return (start ? fmt.format(start) : "Any start") + " – " + (end ? fmt.format(end) : "No end") + " IST";
}
