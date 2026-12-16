import { test, expect } from "@playwright/test";
import { fixture, bytes } from "../fixture";
import { readFile, writeFile } from "node:fs/promises";
import { unzipSync, strFromU8 } from "fflate";
import * as mupdf from "mupdf";

test("draw once, preview both copies, confirm date and generate 42 local signed copies", async ({
  page,
}) => {
  const workbook = await fixture();
  const items = workbook.getWorksheet("Items")!,
    requests = workbook.getWorksheet("Requests")!;
  for (let row = 3; row <= 22; row++) {
    items.getRow(row).values = items.getRow(2).values;
    items.getCell(row, 1).value = `item${row - 1}`;
    items.getCell(row, 8).value = `000TEST${row - 1}`;
    requests.getRow(row).values = requests.getRow(2).values;
    requests.getCell(row, 1).value = `request${row - 1}`;
    requests.getCell(row, 4).value = `item${row - 1}`;
  }
  const traffic: { url: string; method: string }[] = [];
  const errors: string[] = [];
  page.on("request", (r) => traffic.push({ url: r.url(), method: r.method() }));
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.locator("#batch-file").setInputFiles({
    name: "fictional-21.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(await bytes(workbook)),
  });
  await expect(page.locator("#batch-generate")).toBeEnabled();
  const hash = new URL(page.url()).hash;
  await page.locator("#batch-sign").check();
  await expect(page.locator("#batch-generate")).toBeDisabled();
  await page.locator("#batch-signature-date").fill("2026-01-03");
  await page.locator("#batch-signature").scrollIntoViewIfNeeded();
  const box = (await page.locator("#batch-signature").boundingBox())!;
  // Fictional zigzag fixture, never the user's actual signature.
  await page.mouse.move(box.x + 30, box.y + 90);
  await page.mouse.down();
  for (const [x, y] of [
    [80, 35],
    [130, 110],
    [180, 45],
    [250, 90],
  ])
    await page.mouse.move(box.x + x, box.y + y, { steps: 5 });
  await page.mouse.up();
  await expect(page.locator("#batch-preview")).toBeEnabled();
  await page.locator("#batch-preview").click();
  await expect(page.locator("#batch-signature-preview")).toBeVisible();
  await expect(page.locator("#batch-signature-confirm")).toBeEnabled();
  await expect(page.locator("#batch-generate")).toBeDisabled();
  await page.locator("#batch-signature-confirm").check();
  await expect(page.locator("#batch-generate")).toBeEnabled();
  await page.locator("#batch-signature-date").fill("2026-01-04");
  await expect(page.locator("#batch-generate")).toBeDisabled();
  await expect(page.locator("#batch-signature-confirm")).not.toBeChecked();
  await page.locator("#batch-preview").click();
  await expect(page.locator("#batch-signature-preview")).toBeVisible();
  await page
    .locator("#batch-signature-preview")
    .screenshot({ path: "/private/tmp/nfa-fictional-signature-preview.png" });
  await page.locator("#batch-signature-confirm").check();
  const download = page.waitForEvent("download");
  await page.locator("#batch-generate").click();
  const raw = await readFile((await (await download).path())!);
  await writeFile("/private/tmp/nfa-fictional-signed-test.zip", raw);
  const files = unzipSync(raw);
  expect(Object.keys(files).filter((n) => n.endsWith(".pdf"))).toHaveLength(42);
  const manifest = JSON.parse(strFromU8(files["manifest.json"]));
  expect(manifest.forms).toHaveLength(21);
  expect(
    manifest.forms.every(
      (f: { status: string; certification_date: string }) =>
        f.status === "signature-applied-review-required" && f.certification_date === "2026-01-04"
    )
  ).toBe(true);
  expect(strFromU8(files["manifest.json"])).not.toContain('"signature":');
  for (const [name, data] of Object.entries(files).filter(([n]) => n.endsWith(".pdf"))) {
    const doc = mupdf.Document.openDocument(data, "application/pdf") as mupdf.PDFDocument;
    try {
      expect(doc.countPages()).toBe(2);
      const kids = doc.getTrailer().get("Root", "AcroForm", "Fields", 0, "Kids");
      expect(kids.length).toBe(2);
      expect(kids.get(0, "T").asString()).toBe(name.startsWith("ATF/") ? "Page1[0]" : "Page5[0]");
      const p = doc.loadPage(1) as mupdf.PDFPage;
      expect(
        p
          .getWidgets()
          .find((w) => w.getName().includes("DateField9"))!
          .getValue()
      ).toBe("01/04/2026");
      // A baked signature remains an image in page content, not an editable stamp.
      const text = p.toStructuredText("preserve-images");
      try {
        expect(text.asJSON()).toContain("image");
      } finally {
        text.destroy();
      }
    } finally {
      doc.destroy();
    }
  }
  expect(new URL(page.url()).hash).toBe(hash);
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
  expect(await page.evaluate(() => Object.keys(sessionStorage))).toEqual([]);
  expect(
    traffic.every((r) => r.url.startsWith("http://127.0.0.1:8080/") && r.method === "GET")
  ).toBe(true);
  expect(await page.evaluate(() => window.serializeForm().signature)).toBeUndefined();
  await page.locator("#batch-signature-clear").click();
  await expect(page.locator("#batch-generate")).toBeDisabled();
  await expect(page.locator("#batch-signature-preview")).toBeHidden();
  await page.locator("#batch-clear").click();
  await expect(page.locator("#batch-sign")).not.toBeChecked();
  expect(await page.locator("#batch-signature-date").inputValue()).toBe("");
  expect(errors).toEqual([]);
});
