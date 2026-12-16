import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { unzipSync, strFromU8 } from "fflate";
import * as mupdf from "mupdf";
import { validateWorkbook, generateBatch, createTemplate } from "../src/batch";
import { renderPDF } from "../src/pdf";
import { fixture, bytes, set } from "./fixture";

test("blank template is valid XLSX but cannot generate until completed", async () => {
  const result = await validateWorkbook((await createTemplate()).buffer as ArrayBuffer);
  assert(result.issues.some((i) => i.message.includes("at least one")));
  await assert.rejects(() => generateBatch(result, async () => new Uint8Array()));
});
test("real PDF roundtrip fills ATF and CLEO copies, preserves serial zeros, isolates records", async () => {
  const workbook = await fixture();
  const sheet = workbook.getWorksheet("Requests")!;
  sheet.getRow(3).values = sheet.getRow(2).values;
  sheet.getCell(3, 1).value = "request2";
  // Different application type allows another request for the same linked records.
  sheet.getCell(3, 5).value = "ATF FORM 1";
  const result = await validateWorkbook(await bytes(workbook));
  assert.deepEqual(result.issues, []);
  const template = await readFile(
    "static/f_5320.23_national_firearms_act_nfa_responsible_person_questionnaire.pdf"
  );
  const zip = unzipSync(
    await generateBatch(result, (data) =>
      renderPDF(
        data,
        template.buffer.slice(template.byteOffset, template.byteOffset + template.byteLength)
      )
    )
  );
  assert.deepEqual(Object.keys(zip).sort(), [
    "5320.23-request1.pdf",
    "5320.23-request2.pdf",
    "manifest.json",
  ]);
  const manifest = JSON.parse(strFromU8(zip["manifest.json"]));
  assert.equal(manifest.forms.length, 2);
  assert(!strFromU8(zip["manifest.json"]).includes("ALEX"));
  for (const [i, name] of ["5320.23-request1.pdf", "5320.23-request2.pdf"].entries()) {
    const doc = mupdf.Document.openDocument(zip[name], "application/pdf") as mupdf.PDFDocument;
    try {
      assert.equal(doc.countPages(), 4);
      for (const pageIndex of [0, 2]) {
        const page = doc.loadPage(pageIndex) as mupdf.PDFPage;
        const widgets = page.getWidgets();
        if (pageIndex === 0)
          assert.equal(
            widgets.find((w) => w.getName().includes("serial[0]"))!.getValue(),
            "000TEST01"
          );
        else assert(!widgets.some((w) => w.getName().includes("serial[0]")));
        assert(
          widgets
            .find((w) => w.getName().includes("responsibleaddress"))!
            .getValue()
            .includes("ALEX EXAMPLE")
        );
        assert.notEqual(
          widgets.find((w) => w.getName().endsWith(i ? ".form1[0]" : ".form4[0]"))!.getValue(),
          "Off"
        );
      }
    } finally {
      doc.destroy();
    }
  }
});
for (const [label, sheet, field, value] of [
  ["reference", "Requests", "item_id", "missing"],
  ["date", "People", "q3g_dob", "1980-02-30"],
  ["future", "Requests", "certificationDate", "2099-01-01"],
  ["enum", "Items", "q4a_firearmType", "SUPPRESSOR"],
  ["answer", "People", "q6a_intent", ""],
  ["formula", "Items", "q4e_serial", { formula: '"TEST"', result: "TEST" }],
  ["numeric serial", "Items", "q4e_serial", 123],
  ["conditional", "People", "q6m2_exception", "YES"],
  ["UPIN", "People", "q8_hasUpin", "YES"],
  ["citizenship", "People", "q9a_citizenship", "CANADA"],
  ["other", "Items", "q4a_firearmType", "OTHER"],
  ["path", "Requests", "id", "../escape"],
] as const)
  test(`rejects invalid ${label}`, async () => {
    const workbook = await fixture();
    set(workbook, sheet, field, value);
    const result = await validateWorkbook(await bytes(workbook));
    assert(result.issues.length > 0);
    await assert.rejects(() => generateBatch(result, async () => new Uint8Array()));
  });
test("rejects duplicate IDs, duplicate requests, missing sheets and excess rows", async () => {
  for (const mode of ["duplicate", "pair", "missing", "limit"]) {
    const workbook = await fixture();
    const sheet = workbook.getWorksheet("Requests")!;
    if (mode === "missing") workbook.removeWorksheet("Items");
    else if (mode === "limit") sheet.getCell(252, 1).value = "overflow";
    else {
      sheet.getRow(3).values = sheet.getRow(2).values;
      if (mode === "pair") sheet.getCell(3, 1).value = "request2";
    }
    assert((await validateWorkbook(await bytes(workbook))).issues.length > 0, mode);
  }
});
test("renderer failure aborts ZIP", async () => {
  const result = await validateWorkbook(await bytes(await fixture()));
  await assert.rejects(() =>
    generateBatch(result, async () => {
      throw new Error("test failure");
    })
  );
});

test("prevents case-insensitive filename collisions and extra address lines", async () => {
  const workbook = await fixture();
  const sheet = workbook.getWorksheet("Requests")!;
  sheet.getRow(3).values = sheet.getRow(2).values;
  sheet.getCell(3, 1).value = "REQUEST1";
  sheet.getCell(3, 5).value = "ATF FORM 1";
  set(workbook, "Applicants", "q2_address", "LINE 1\nLINE 2\nLINE 3");
  const result = await validateWorkbook(await bytes(workbook));
  assert(result.issues.some((i) => i.message.includes("ignoring case")));
  assert(result.issues.some((i) => i.message.includes("Too many lines")));
});

test("rejects corrupt ZIP and overlarge workbook input", async () => {
  await assert.rejects(() => validateWorkbook(new Uint8Array([1, 2, 3]).buffer));
  await assert.rejects(() => validateWorkbook(new ArrayBuffer(10 * 1024 * 1024 + 1)));
});

test("accepts Google Sheets exports with formatting-only rows beyond input limit", async () => {
  const workbook = await fixture();
  for (const name of ["Applicants", "People", "Items", "Requests"]) {
    const sheet = workbook.getWorksheet(name)!;
    sheet.getCell(1000, 1).numFmt = "@";
    sheet.getCell(1000, 2).value = "";
  }
  const result = await validateWorkbook(await bytes(workbook));
  assert.equal(result.requests.length, 1);
  assert.deepEqual(result.issues, []);
});

test("manufacturer locality stays on the second visible line in both copies", async () => {
  const workbook = await fixture();
  set(workbook, "Items", "q4b_name", "ANGSTADT ARMS LLC");
  set(workbook, "Items", "q4b_address", "701 ATANDO AVE, STE E\nCHARLOTTE, NC 28206");
  const result = await validateWorkbook(await bytes(workbook));
  const template = await readFile(
    "static/f_5320.23_national_firearms_act_nfa_responsible_person_questionnaire.pdf"
  );
  const output = await renderPDF(
    result.requests[0].data,
    template.buffer.slice(template.byteOffset, template.byteOffset + template.byteLength)
  );
  const doc = mupdf.Document.openDocument(output, "application/pdf") as mupdf.PDFDocument;
  try {
    assert(doc.getTrailer().get("Root", "AcroForm", "XFA").isNull());
    assert.equal(doc.getTrailer().get("Root", "AcroForm", "NeedAppearances").asBoolean(), false);
    for (const index of [0, 2]) {
      const page = doc.loadPage(index) as mupdf.PDFPage;
      const field = page.getWidgets().find((w) => w.getName().includes("importeraddress"))!;
      assert.equal(
        field.getValue(),
        "ANGSTADT ARMS LLC, 701 ATANDO AVE, STE E\nCHARLOTTE, NC 28206"
      );
      assert(field.getRect()[3] - field.getRect()[1] >= 30);
    }
  } finally {
    doc.destroy();
  }
});
