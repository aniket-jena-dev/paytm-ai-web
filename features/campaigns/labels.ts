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
  return status.slice(0, 1).toUpperCase() + status.slice(1).replaceAll("_", " ");
}
