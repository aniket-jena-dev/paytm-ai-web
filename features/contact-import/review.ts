import { getCountries, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/max";
import { z } from "zod";
import {
  extraColumns, isSensitiveColumn, ImportError, type Contact, type ContactFile, type ImportOptions, type ImportSummary, type ReviewedRow,
} from "./contract";

export type ExistingContact = { id: string; phone: string | null; email: string | null; deletedAt: Date | null };

const emailSchema = z.email().max(254);
// Leave room for row numbers, dispositions and the signed preview token.
const MAX_PREVIEW_VALUES_BYTES = 3 * 1024 * 1024;

export function importCountries() {
  const labels = new Intl.DisplayNames("en", { type: "region" });
  return getCountries().map((code) => ({ code, label: labels.of(code) ?? code }))
    .sort((left, right) => left.label.localeCompare(right.label));
}

function normalizePhone(text: string, country: CountryCode) {
  const candidate = text.startsWith("00") ? "+" + text.slice(2) : text;
  const phone = parsePhoneNumberFromString(candidate, { defaultCountry: country, extract: false });
  return phone?.isValid() && !phone.ext ? phone : undefined;
}

const clean = (value: string) => value.replace(/\s+/gu, " ").trim();

function identities(phone?: string | null, email?: string | null) {
  return [...(phone ? ["phone:" + phone] : []), ...(email ? ["email:" + email] : [])];
}

export function normalizeRows(file: ContactFile, options: ImportOptions): ReviewedRow[] {
  const country = getCountries().find((code) => code === options.country);
  if (!country) throw new ImportError("Choose a supported default country.");
  const indexes = Object.values(options.mapping);
  if (!file.rows.length || indexes.some((index) => index >= file.headers.length)) {
    throw new ImportError("Choose an available column for each mapped field.");
  }

  if (indexes.some((index) => isSensitiveColumn(file.headers[index]))) {
    throw new ImportError("Sensitive columns cannot be mapped. Remove them from the file before importing.");
  }
  const mapping = options.mapping;
  const extras = extraColumns(file.headers, mapping).filter((column) => !column.privateField && !options.ignored.includes(column.index));
  return file.rows.map(({ number, cells }) => {
    const read = (index?: number) => index === undefined ? "" : clean(cells[index] ?? "");
    const name = read(mapping.name);
    const [given, ...family] = name.split(" ");
    const firstName = read(mapping.firstName) || given || "Unnamed contact";
    const lastName = read(mapping.lastName) || family.join(" ") || null;
    const phone = read(mapping.phone);
    const email = read(mapping.email).toLowerCase();
    const productInterest = read(mapping.productInterest);
    const preferredLanguage = read(mapping.preferredLanguage);
    const preview = { row: number, name: [firstName, lastName].filter(Boolean).join(" "), phone, email };
    const normalizedPhone = phone ? normalizePhone(phone, country) : undefined;

    if (cells.slice(file.headers.length).some((value) => value.trim())) {
      return { ...preview, status: "review", reason: "Row contains more values than the source header" };
    }
    if (options.mode === "voice" && (!phone || !(read(mapping.firstName) || given))) {
      return { ...preview, status: "review", reason: "Voice audience rows require a name and phone number" };
    }
    if (!phone && !email) return { ...preview, status: "review", reason: "Missing phone and email" };
    if (phone && !normalizedPhone) return { ...preview, status: "review", reason: "Invalid phone for the selected country" };
    if (email && !emailSchema.safeParse(email).success) return { ...preview, status: "review", reason: "Invalid email address" };
    if (firstName.length > 120 || (lastName?.length ?? 0) > 120 || productInterest.length > 120 || preferredLanguage.length > 80 ||
      [firstName, lastName, productInterest, preferredLanguage].some((value) => value?.includes("\u0000"))) {
      return { ...preview, status: "review", reason: "Mapped field is too long or contains invalid text" };
    }

    const customFields = Object.fromEntries(extras.flatMap(({ index, label }) => {
      const value = (cells[index] ?? "").trim();
      return value ? [[label, value]] : [];
    }));
    if (Object.entries(customFields).some(([key, value]) => key.includes("\u0000") || value.includes("\u0000"))) {
      return { ...preview, status: "review", reason: "Extra column contains invalid text" };
    }
    const contact: Contact = {
      customFields,
      row: number, firstName, lastName, phone: normalizedPhone?.number ?? null, email: email || null,
      productInterest: productInterest || null, preferredLanguage: preferredLanguage || null,
    };
    return { ...preview, customFields, phone: contact.phone ?? "", status: "ready", reason: "Ready to import", contact };
  });
}

export function lookupKeys(rows: ReviewedRow[], defaultCountry: string) {
  const emails = new Set<string>();
  const phones = new Set<string>();
  const seen = new Set<string>();
  for (const { contact } of rows) {
    if (contact?.email) emails.add(contact.email);
    if (!contact?.phone || seen.has(contact.phone)) continue;
    seen.add(contact.phone);
    const phone = normalizePhone(contact.phone, defaultCountry as CountryCode);
    if (!phone) continue;
    const digits = phone.number.slice(1);
    phones.add(digits);
    phones.add("00" + digits);
    if (phone.country === defaultCountry) {
      phones.add(phone.nationalNumber);
      phones.add(phone.formatNational().replace(/[^0-9]/g, ""));
    }
  }
  return { emails: [...emails], phones: [...phones] };
}

export function prepareImport(file: ContactFile, options: ImportOptions) {
  const rows = normalizeRows(file, options);
  // Shared worksheet strings and repeated metadata keys can make the JSON
  // preview many times larger than the uploaded file, even with short values.
  let bytes = 0;
  for (const { name, phone, email, customFields } of rows) {
    bytes += Buffer.byteLength(JSON.stringify({ name, phone, email, customFields }));
    if (bytes > MAX_PREVIEW_VALUES_BYTES) {
      throw new ImportError("This preview is too large. Deselect extra fields or split the file into smaller batches.");
    }
  }
  return { rows, keys: lookupKeys(rows, options.country), country: options.country };
}

const differs = (a: string | null, b: string | null) => Boolean(a && b && a !== b);

export function reviewRows(rows: ReviewedRow[], found: ExistingContact[], defaultCountry: string): ReviewedRow[] {
  const existingByKey = new Map<string, ExistingContact[]>();
  for (const item of found) {
    const normalized = { ...item,
      phone: item.phone ? normalizePhone(item.phone.trim(), defaultCountry as CountryCode)?.number ?? null : null,
      email: item.email?.trim().toLowerCase() ?? null,
    };
    for (const key of identities(normalized.phone, normalized.email)) {
      const matches = existingByKey.get(key);
      if (matches) matches.push(normalized);
      else existingByKey.set(key, [normalized]);
    }
  }

  const rowsByKey = new Map<string, ReviewedRow[]>();
  for (const row of rows) {
    if (!row.contact) continue;
    for (const key of identities(row.contact.phone, row.contact.email)) {
      const matches = rowsByKey.get(key);
      if (matches) matches.push(row);
      else rowsByKey.set(key, [row]);
    }
  }

  const visited = new Set<number>();
  const disposition = new Map<number, Pick<ReviewedRow, "status" | "reason">>();
  for (const original of rows) {
    if (!original.contact || visited.has(original.row)) continue;
    const group = [original];
    const groupKeys = new Set<string>();
    visited.add(original.row);

    for (const item of group) {
      if (!item.contact) continue;
      for (const key of identities(item.contact.phone, item.contact.email)) {
        if (groupKeys.has(key)) continue;
        groupKeys.add(key);
        for (const match of rowsByKey.get(key) ?? []) {
          if (visited.has(match.row)) continue;
          visited.add(match.row);
          group.push(match);
        }
      }
    }

    const phones = [...groupKeys].filter((key) => key.startsWith("phone:"));
    const emails = [...groupKeys].filter((key) => key.startsWith("email:"));
    const existing = new Map([...groupKeys].flatMap((key) => existingByKey.get(key) ?? [])
      .map((item) => [item.id, item]));
    const match = [...existing.values()][0];
    const groupPhone = phones[0]?.slice(6) ?? null;
    const groupEmail = emails[0]?.slice(6) ?? null;
    let reason: string | undefined;
    if (phones.length > 1 || emails.length > 1) reason = "Conflicting phone or email in the file";
    else if (existing.size > 1) reason = "Phone and email match different workspace contacts";
    else if (match?.deletedAt) reason = "Matches an archived workspace contact";
    else if (match && (differs(groupPhone, match.phone) || differs(groupEmail, match.email))) {
      reason = "A workspace contact has conflicting contact information";
    }

    // Prefer the existing row with both supplied methods when the file repeats a contact.
    const best = group.find((item) => item.contact?.phone && item.contact.email) ?? group[0];
    for (const item of group) {
      if (reason) disposition.set(item.row, { status: "review", reason });
      else if (match) disposition.set(item.row, { status: "duplicate", reason: "Already in this workspace" });
      else if (item !== best) disposition.set(item.row, { status: "duplicate", reason: "Repeated in this file" });
    }
  }
  return rows.map((row) => ({ ...row, ...disposition.get(row.row) }));
}

export function summarize(rows: ReviewedRow[]): ImportSummary {
  const summary: ImportSummary = { ready: 0, duplicate: 0, review: 0 };
  rows.forEach(({ status }) => summary[status]++);
  return summary;
}
