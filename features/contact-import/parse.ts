import { createHash } from "node:crypto";
import { parse } from "csv-parse/sync";
import { zipSync } from "fflate";
import readExcel, { type Row } from "read-excel-file/node";
import { fromBufferPromise } from "yauzl";
import { ImportError, MAX_COLUMNS, MAX_FILE_BYTES, MAX_IMPORT_ROWS, type ContactFile } from "./contract";

const MAX_EXPANDED_BYTES = 8 * 1024 * 1024;
const MAX_WORKBOOK_ENTRIES = 150;
const MAX_SHEETS = 20;
const MAX_CELL_LENGTH = 2_000;

function validateCellReferences(xml: string) {
  let sheets = 0;
  const sheetTag = /<(?:[\w.-]+:)?sheet(?=[\s/>])/g;
  while (sheetTag.exec(xml)) {
    if (++sheets > MAX_SHEETS) throw new ImportError("The workbook contains more than 20 worksheets.");
  }
  for (const [open] of xml.matchAll(/<(?:[\w.-]+:)?c(?=[\s/>])[^>]*>/g)) {
    const reference = /\sr\s*=\s*["']([A-Z]{1,3})([1-9][0-9]{0,6})["']/.exec(open);
    if (!reference) throw new ImportError("The workbook has an unsupported cell reference.");
    const col = Array.from(reference[1]).reduce((value, letter) => value * 26 + letter.charCodeAt(0) - 64, 0);
    if (col > MAX_COLUMNS || Number(reference[2]) > MAX_IMPORT_ROWS + 1) {
      throw new ImportError("The workbook exceeds 1,000 rows or 60 columns. Save a smaller copy.");
    }
  }
}

async function boundedWorkbook(bytes: Buffer) {
  const zip = await fromBufferPromise(bytes, { strictFileNames: true, validateEntrySizes: true });
  const entries: Record<string, Uint8Array> = {};
  try {
    let size = 0;
    let worksheets = 0;
    for await (const entry of zip.eachEntry()) {
      if (zip.entryCount > MAX_WORKBOOK_ENTRIES) throw new ImportError("The workbook has too many embedded parts.");
      size += entry.uncompressedSize;
      if (size > MAX_EXPANDED_BYTES) throw new ImportError("The workbook expands beyond the supported size.");
      if (!entry.fileName.endsWith(".xml") && !entry.fileName.endsWith(".rels")) continue;
      if (Object.hasOwn(entries, entry.fileName)) throw new ImportError("The workbook has duplicate archive entries.");
      if (/^xl\/worksheets\/[^/]+\.xml$/.test(entry.fileName) && ++worksheets > MAX_SHEETS) {
        throw new ImportError("The workbook contains more than 20 worksheets.");
      }

      // Pass only validated XML to the Excel reader so it never processes the original archive.
      const stream = await zip.openReadStreamPromise(entry);
      const chunks: Buffer[] = [];
      for await (const part of stream) {
        chunks.push(Buffer.from(part));
      }
      const data = Buffer.concat(chunks);
      const content = new TextDecoder("utf-8", { fatal: true }).decode(data);
      if (/<!DOCTYPE|<!ENTITY/i.test(content) || content.includes("\u0000")) {
        throw new ImportError("The workbook uses unsupported XML.");
      }
      validateCellReferences(content);
      entries[entry.fileName] = data;
    }
  } finally {
    zip.close();
  }
  return zipSync(entries, { level: 0 });
}

function rowStrings(row: Row<string>) {
  return row.map((cell) => cell instanceof Date ? cell.toISOString() : String(cell ?? ""));
}

function readCsv(bytes: Buffer) {
  const csv = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  if (csv.includes("\u0000")) throw new ImportError("Save the CSV using UTF-8 text encoding.");
  const rows = parse(csv, {
    bom: true,
    relax_column_count: true,
    max_record_size: 24_000,
    to: MAX_IMPORT_ROWS + 2,
  }) as string[][];
  return [{ sheet: "CSV", data: rows }];
}

export async function parseContactFile(file: File, selectedSheet: number, allowEmpty = false): Promise<ContactFile> {
  if (!file.size || file.size > MAX_FILE_BYTES) throw new ImportError("Choose a nonempty file no larger than 2 MB.");
  const extension = /\.(csv|xlsx)$/i.exec(file.name)?.[1].toLowerCase();
  if (!extension) throw new ImportError("Upload a UTF-8 CSV or an Excel .xlsx workbook.");

  const bytes = Buffer.from(await file.arrayBuffer());
  let sheets: { sheet: string; data: Row<string>[] }[];
  try {
    if (extension === "xlsx") {
      const sanitized = await boundedWorkbook(bytes);
      sheets = await readExcel(sanitized, { parseNumber: (numberText) => numberText });
    } else {
      sheets = readCsv(bytes);
    }
  } catch (error) {
    if (error instanceof ImportError) throw error;
    throw new ImportError(extension === "xlsx"
      ? "This workbook could not be read. Save a fresh .xlsx copy and try again."
      : "This CSV could not be read. Check the separators, quotation marks, and UTF-8 encoding.");
  }

  const view = sheets[selectedSheet - 1];
  if (!view || sheets.length > MAX_SHEETS) throw new ImportError("Choose a sheet from this workbook.");
  if (view.data.length > MAX_IMPORT_ROWS + 1) throw new ImportError("The selected sheet exceeds 1,000 data rows.");
  let textBytes = 0;
  const rows = view.data.map((source) => {
    const row = rowStrings(source);
    if (row.length > MAX_COLUMNS || row.some((value) => value.length > MAX_CELL_LENGTH)) {
      throw new ImportError("The selected sheet exceeds 60 columns or includes a cell longer than 2,000 characters.");
    }
    // The archive limit counts shared strings once. Count each reference
    // before expanding metadata and formatting values for the preview.
    for (const value of row) textBytes += Buffer.byteLength(value);
    if (textBytes > MAX_EXPANDED_BYTES) throw new ImportError("This sheet contains too much text. Split it into smaller batches.");
    return row;
  });

  const [header, ...data] = rows;
  const hasHeader = header?.some((value) => value.trim());
  if (!allowEmpty && !hasHeader) throw new ImportError("The selected sheet needs column headers in its first row.");
  const populated = (hasHeader ? data : []).flatMap((cells, index) => cells.some((value) => value.trim())
    ? [{ number: index + 2, cells }]
    : []);
  if (!allowEmpty && populated.length === 0) throw new ImportError("The selected sheet has no contact rows.");

  return {
    name: Array.from(file.name.normalize("NFC")).filter((char) => char >= " " && char !== "\x7f")
      .join("").slice(0, 200) || "Contacts",
    fingerprint: createHash("sha256").update(bytes).digest("hex"),
    selectedSheet,
    sheets: sheets.map(({ sheet }) => sheet),
    headers: (hasHeader ? header : []).map((value, index) => value.trim().slice(0, 120) || `Column ${index + 1}`),
    rows: populated,
  };
}
