import assert from "node:assert/strict";
import test from "node:test";
import { strToU8, zipSync } from "fflate";
import { importOptions, suggestMapping } from "./contract";
import { parseContactFile } from "./parse";
import { lookupKeys, normalizeRows, prepareImport, reviewRows, summarize } from "./review";

const options = importOptions.parse({ sheet: 1, country: "IN", mapping: { name: 0, phone: 1, email: 2 } });

const textFile = (rows: string) => new File(["\ufeffName,Phone,Email\n", rows], "fixture.csv");

function workbook(cellReference = "B2", repeatedRows = 0) {
  const sheet = (name: string, number: string, phoneCell: string) => `<?xml version="1.0"?>
    <worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
      <sheetData>
        <row r="1"><c r="A1" t="inlineStr"><is><t>Name</t></is></c><c r="B1" t="inlineStr"><is><t>Phone</t></is></c></row>
        <row r="2"><c r="A2" t="inlineStr"><is><t>${name}</t></is></c><c r="${phoneCell}"><v>${number}</v></c></row>
      </sheetData>
    </worksheet>`;
  const xml = {
    "[Content_Types].xml": '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>',
    "_rels/.rels": `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
      <Relationship Id="workbook" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml" />
    </Relationships>`,
    "xl/workbook.xml": `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
      xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
      <sheets>
        <sheet name="January" sheetId="1" r:id="rId1" />
        <sheet name="February" sheetId="2" r:id="rId2" />
      </sheets>
    </workbook>`,
    "xl/_rels/workbook.xml.rels": `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
      <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml" />
      <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml" />
    </Relationships>`,
    "xl/worksheets/sheet1.xml": sheet("Demo One", "919876543210", "B2"),
    "xl/worksheets/sheet2.xml": sheet("Demo Two", "919876543211", cellReference)
      .replace("</sheetData>", Array.from({ length: repeatedRows }, (_, i) =>
        `<row r="${i + 3}">${Array.from("ABCDE", col => `<c r="${col}${i + 3}" t="s"><v>0</v></c>`).join("")}</row>`,
      ).join("") + "</sheetData>"),
    "xl/sharedStrings.xml": `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>${"x".repeat(2000)}</t></si></sst>`,
  };
  const bytes = zipSync(Object.fromEntries(Object.entries(xml).map(([path, contents]) => [path, strToU8(contents)])));
  return new File([Uint8Array.from(bytes)], "contact-fixture.xlsx");
}

test("parses UTF-8 CSV with quoted text, normalizes contact fields, and flags malformed rows", async () => {
  const file = await parseContactFile(textFile('"Demo, Name",98765 43210,DEMO@EXAMPLE.TEST\nDemo Broken,abc,\n'), 1);
  assert.deepEqual(suggestMapping(file.headers), options.mapping);
  const [ready, failed] = normalizeRows(file, options);
  assert.equal(ready.contact?.firstName, "Demo,");
  assert.equal(ready.contact?.phone, "+919876543210");
  assert.equal(ready.contact?.email, "demo@example.test");
  assert.equal(failed.status, "review");
  assert.match(failed.reason, /phone/i);
});

test("lists workbook sheets and preserves the complete stored numeric phone value", async () => {
  const file = await parseContactFile(workbook(), 2);
  assert.deepEqual(file.sheets, ["January", "February"]);
  assert.deepEqual(file.rows[0], { number: 2, cells: ["Demo Two", "919876543211"] });
});

test("counts repeated Excel shared strings against the selected worksheet text budget", async () => {
  const file = workbook("B2", 850);
  assert(file.size < 100_000);
  await assert.rejects(parseContactFile(file, 2), /too much text/i);
});

test("bounds preview JSON including repeated field labels and accepts a reduced mapping", async () => {
  const labels = Array.from({ length: 30 }, (_, i) => "x".repeat(115) + i);
  const row = ["Demo", "9876543210", "test@example.test", ...labels.map(() => "1")].join(",");
  const csv = ["Name,Phone,Email," + labels.join(","), ...Array(1000).fill(row)].join("\n");
  const file = await parseContactFile(new File([csv], "metadata.csv"), 1);
  assert.throws(() => prepareImport(file, options), /preview is too large/i);
  const trimmed = prepareImport(file, { ...options, ignored: labels.map((_, i) => i + 3) });
  assert.equal(trimmed.rows.length, 1000);
  assert.deepEqual(trimmed.keys.emails, ["test@example.test"]);
  assert.deepEqual(trimmed.keys.phones, lookupKeys(trimmed.rows.slice(0, 1), "IN").phones);
});

test("reports invalid upload formats and rejects worksheet cells beyond the supported dimensions", async () => {
  await assert.rejects(parseContactFile(new File(["bad"], "contacts.xls"), 1), /\.xlsx/);
  await assert.rejects(parseContactFile(workbook("B1002"), 2), /1,000 rows/);
  await assert.rejects(parseContactFile(new File([new Uint8Array([255])], "invalid.csv"), 1), /UTF-8/);
});

test("classifies normalized repeats and conflicting identity groups without writing contact data", async () => {
  const file = await parseContactFile(textFile([
    "Demo A,9876543210,a@example.test",
    "Demo A copy,+91 98765 43210,A@EXAMPLE.TEST",
    "Demo B,9876543211,b@example.test",
    "Demo B bad,9876543212,b@example.test",
    "Demo C,9876543213,c@example.test",
    "Demo D,9876543214,d@example.test",
  ].join("\n")), 1);
  const rows = normalizeRows(file, options);
  const keys = lookupKeys(rows, options.country);
  assert(keys.phones.includes("9876543210"));
  assert(keys.phones.includes("919876543210"));
  const reviewed = reviewRows(rows, [
    { id: "persisted-c", phone: "+91 98765 43213", email: "C@EXAMPLE.TEST", deletedAt: null },
    { id: "archived-d", phone: "9876543214", email: null, deletedAt: new Date("2025-01-01") },
  ], options.country);
  assert.deepEqual(reviewed.map((row) => row.status), ["ready", "duplicate", "review", "review", "duplicate", "review"]);
  assert.match(reviewed.at(-1)!.reason, /archived/);
  assert.deepEqual(summarize(reviewed), { ready: 1, duplicate: 2, review: 3 });
});

test("holds incoming phone and email when they match different workspace leads", async () => {
  const file = await parseContactFile(textFile("Demo Contact,9876543210,contact@example.test"), 1);
  const result = reviewRows(normalizeRows(file, options), [
    { id: "phone", phone: "+919876543210", email: null, deletedAt: null },
    { id: "email", phone: null, email: "contact@example.test", deletedAt: null },
  ], options.country);
  assert.equal(result[0].status, "review");
  assert.match(result[0].reason, /different workspace contacts/);
});

test("voice imports require a name and phone and preserve selected extra columns independently of provenance", async () => {
  const file = await parseContactFile(new File([[
    "name,phone_number,email,City,City,contactImport,Password,Ignore",
    "Demo,+12025550142,demo@example.test,Pune,Delhi,user value,private,omit",
    ",+12025550143,noname@example.test,,,,,",
    "Email Only,,only@example.test,,,,,",
  ].join("\n")], "voice.csv"), 1);
  const mapping = suggestMapping(file.headers);
  const voice = importOptions.parse({ sheet: 1, country: "US", mode: "voice", mapping, ignored: [7] });
  const rows = normalizeRows(file, voice);
  assert.deepEqual(rows[0].contact?.customFields, { City: "Pune", "City (2)": "Delhi", contactImport: "user value" });
  assert.deepEqual(rows.map((r) => r.status), ["ready", "review", "review"]);
  assert.equal(normalizeRows(file, { ...voice, mode: "general" })[2].status, "ready");
  assert.equal(importOptions.safeParse({ ...voice, mapping: { email: 2 } }).success, false);
});

test("rejects credential and identity columns mapped to normal fields", async () => {
  const file = await parseContactFile(new File([
    "name,phone_number,UPI PIN,Aadhaar number,PAN No\nDemo,+12025550142,private,private,private",
  ], "sensitive.csv"), 1);
  const parsed = importOptions.parse({ sheet: 1, country: "US", mode: "voice", mapping: { name: 0, phone: 1 } });
  assert.deepEqual(normalizeRows(file, parsed)[0].contact?.customFields, {});
  assert.throws(() => normalizeRows(file, { ...parsed, mapping: { name: 2, phone: 1 } }), /Sensitive columns/);
});
