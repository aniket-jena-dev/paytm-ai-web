import { z } from "zod";

export const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 1_000;
export const MAX_COLUMNS = 60;

export const contactFields = {
  name: "Full name",
  firstName: "First name",
  lastName: "Last name",
  phone: "Phone",
  email: "Email",
  productInterest: "Product interest",
  preferredLanguage: "Preferred language",
} as const;

export type ContactField = keyof typeof contactFields;

const column = z.number().int().min(0).max(MAX_COLUMNS - 1).optional();
export const mappingSchema = z.strictObject({
  name: column,
  firstName: column,
  lastName: column,
  phone: column,
  email: column,
  productInterest: column,
  preferredLanguage: column,
}).refine((mapping) => {
  const used = Object.values(mapping).filter((value) => value !== undefined);
  return new Set(used).size === used.length;
}, "Map each column to only one field.").refine(
  (mapping) => mapping.phone !== undefined || mapping.email !== undefined,
  "Map at least one contact method.",
);

export type ColumnMapping = z.infer<typeof mappingSchema>;

export const importOptions = z.strictObject({
  sheet: z.number().int().min(1).max(20),
  country: z.string().regex(/^[A-Z]{2}$/),
  mapping: mappingSchema,
  mode: z.enum(["general", "voice"]).default("general"),
  ignored: z.array(z.number().int().min(0).max(MAX_COLUMNS - 1)).max(MAX_COLUMNS).default([]),
}).refine(({ mode, mapping }) => mode !== "voice" ||
  (mapping.phone !== undefined && (mapping.name !== undefined || mapping.firstName !== undefined)),
  "For a voice audience, map a name and a phone number.");
export type ImportOptions = z.infer<typeof importOptions>;
export type ImportRow = { number: number; cells: string[] };
export type ContactFile = {
  name: string;
  fingerprint: string;
  selectedSheet: number;
  sheets: string[];
  headers: string[];
  rows: ImportRow[];
};
export type Contact = {
  customFields: Record<string, string>;
  row: number;
  firstName: string;
  lastName: string | null;
  phone: string | null;
  email: string | null;
  productInterest: string | null;
  preferredLanguage: string | null;
};
export type ReviewStatus = "ready" | "duplicate" | "review";
export type ReviewedRow = {
  row: number;
  status: ReviewStatus;
  reason: string;
  name: string;
  phone: string;
  email: string;
  customFields?: Record<string, string>;
  contact?: Contact;
};
export type ImportSummary = { ready: number; duplicate: number; review: number };
export type ContactPreview = {
  token: string;
  rows: Omit<ReviewedRow, "contact">[];
  summary: ImportSummary;
};
export type ImportReceipt = { imported: number; duplicate: number; review: number; batchId: string };

const aliases: Record<ContactField, string[]> = {
  name: ["name", "fullname", "contactname", "customername"],
  firstName: ["firstname", "givenname", "fname"],
  lastName: ["lastname", "surname", "familyname", "lname"],
  phone: ["phone", "phonenumber", "mobile", "mobilenumber", "contactnumber", "telephone"],
  email: ["email", "emailaddress", "contactemail", "workemail"],
  productInterest: ["product", "productinterest", "interest"],
  preferredLanguage: ["preferredlanguage", "language", "locale"],
};

export function suggestMapping(headers: string[]): ColumnMapping {
  const normalized = headers.map((header) => header.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const suggested: ColumnMapping = {};
  for (const [field, names] of Object.entries(aliases) as [ContactField, string[]][]) {
    const matches = normalized.flatMap((key, index) => names.includes(key) ? [index] : []);
    if (matches.length === 1) suggested[field] = matches[0];
  }
  return suggested;
}

export class ImportError extends Error {}

export function isSensitiveColumn(header: string) {
  const normalized = header.toLowerCase().replace(/[^a-z0-9]/g, "");
  return /password|passcode|credential|pin(number|code)?$|onetime(password|code)|otp|card(number|no|details)|cvv|cvc|apikey|accesstoken|aadhaar|aadhar|^(pan|pannumber|panno)$|bankaccountnumber/.test(normalized);
}

export function extraColumns(headers: string[], mapping: ColumnMapping) {
  const mapped = new Set(Object.values(mapping));
  const used = new Set<string>();
  return headers.flatMap((header, index) => {
    if (mapped.has(index)) return [];
    const privateField = isSensitiveColumn(header);
    const raw = header.trim() || "Column " + (index + 1);
    const base = Object.hasOwn(Object.prototype, raw) ? "Column " + (index + 1) + " · " + raw : raw;
    let label = base;
    let suffix = 2;
    while (used.has(label)) label = base + " (" + suffix++ + ")";
    used.add(label);
    return [{ index, label, privateField }];
  });
}
