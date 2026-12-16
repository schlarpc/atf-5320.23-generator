import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as mupdf from "mupdf";
import { unzipSync, strFromU8 } from "fflate";
import { batchPerson, signedBatch, validCertificationDate } from "../src/batch-signing";
import { validateWorkbook, generateBatch } from "../src/batch";
import { renderPDF } from "../src/pdf";
import { fixture, bytes } from "./fixture";

test("signature/date approval is explicit, immutable and limited to one person", async () => {
  const source = await validateWorkbook(await bytes(await fixture()));
  const original = JSON.stringify(source);
  const options = {
    signature: "fictional-test-token",
    certificationDate: "2026-01-03",
    reviewed: true,
  };
  const signed = signedBatch(source, options);
  assert.equal(batchPerson(source), "ALEX EXAMPLE");
  assert.equal(signed.requests[0].data.signature, options.signature);
  assert.equal(signed.requests[0].data.certificationDate, "2026-01-03");
  assert.equal(JSON.stringify(source), original);
  for (const change of [
    { reviewed: false },
    { signature: "" },
    { certificationDate: "2099-01-01" },
    { certificationDate: "2026-02-30" },
  ])
    assert.throws(() => signedBatch(source, { ...options, ...change }));
  const mixed = {
    ...source,
    requests: [
      ...source.requests,
      { id: "other", row: 3, data: { ...source.requests[0].data, q3a_fullName: "ANOTHER PERSON" } },
    ],
  };
  assert.equal(batchPerson(mixed), null);
  assert.throws(() => signedBatch(mixed, options));
  assert(validCertificationDate("2024-02-29"));
  assert(!validCertificationDate("2025-02-29"));
});

test("separate copy ZIP preserves canonical editable fields and excludes ATF-only fields from CLEO", async () => {
  const source = await validateWorkbook(await bytes(await fixture()));
  const t = await readFile(
    "static/f_5320.23_national_firearms_act_nfa_responsible_person_questionnaire.pdf"
  );
  const template = t.buffer.slice(t.byteOffset, t.byteOffset + t.byteLength);
  const files = unzipSync(await generateBatch(source, (data) => renderPDF(data, template), true));
  assert.deepEqual(Object.keys(files).sort(), [
    "ATF/5320.23-request1-ATF.pdf",
    "CLEO/5320.23-request1-CLEO.pdf",
    "manifest.json",
  ]);
  for (const copy of ["ATF", "CLEO"]) {
    const d = mupdf.Document.openDocument(
      files[`${copy}/5320.23-request1-${copy}.pdf`],
      "application/pdf"
    ) as mupdf.PDFDocument;
    try {
      assert.equal(d.countPages(), 2);
      const kids = d.getTrailer().get("Root", "AcroForm", "Fields", 0, "Kids");
      assert.equal(kids.length, 2);
      assert.equal(kids.get(0, "T").asString(), copy === "ATF" ? "Page1[0]" : "Page5[0]");
      const widgets = (d.loadPage(0) as mupdf.PDFPage).getWidgets();
      assert.equal(
        widgets.find((w) => w.getName().includes("Model[0]"))!.getValue(),
        "EXAMPLE MODEL"
      );
      assert.equal(
        widgets.some((w) => w.getName().includes("ssn2f")),
        copy === "ATF"
      );
    } finally {
      d.destroy();
    }
  }
  assert(!strFromU8(files["manifest.json"]).includes('signature":'));
});
