import { test, expect } from "@playwright/test";
import { fixture, bytes } from "../fixture";
import { unzipSync } from "fflate";
import { readFile } from "node:fs/promises";

test("template download, batch validation, ZIP, privacy, clear and single-form regression", async ({
  page,
}) => {
  const errors: string[] = [];
  const requests: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => requests.push(r.url()));
  await page.goto("/");
  const templateDownload = page.waitForEvent("download");
  await page.locator("#batch-template").click();
  expect((await templateDownload).suggestedFilename()).toBe("5320.23-batch-template.xlsx");
  await page.screenshot({ path: "/private/tmp/nfa-batch-ui.png", fullPage: false });
  const hash = new URL(page.url()).hash;
  await page.locator("#batch-file").setInputFiles({
    name: "fictional.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(await bytes(await fixture())),
  });
  await expect(page.locator("#batch-generate")).toBeEnabled();
  expect(new URL(page.url()).hash).toBe(hash);
  const zipDownload = page.waitForEvent("download");
  await page.locator("#batch-generate").click();
  const zip = unzipSync(await readFile((await (await zipDownload).path())!));
  expect(Object.keys(zip)).toEqual(["5320.23-request1.pdf", "manifest.json"]);
  expect(requests.every((url) => url.startsWith("http://127.0.0.1:8080/"))).toBe(true);
  expect(requests.every((url) => !/ALEX|000TEST|EXAMPLE/.test(url))).toBe(true);
  await page.locator("#batch-clear").click();
  await expect(page.locator("#batch-generate")).toBeDisabled();
  expect(await page.locator("#batch-file").inputValue()).toBe("");
  // Keep the original HTML workflow and window entry point working.
  await page.locator("#q3a_fullName").fill("SINGLE TEST PERSON");
  await page.evaluate(() => {
    window.PREFILL_CONFIG = { q2_fullName: { value: "LOCKED EXAMPLE TRUST", readonly: true } };
    (document.getElementById("q2_fullName") as HTMLInputElement).disabled = true;
  });
  const singleDownload = page.waitForEvent("download");
  await page.evaluate(() => window.generatePDF());
  const single = await singleDownload;
  expect(single.suggestedFilename()).toContain("SINGLE_TEST_PERSON");
  const mupdf = await import("mupdf");
  const doc = mupdf.Document.openDocument(
    await readFile((await single.path())!),
    "application/pdf"
  ) as import("mupdf").PDFDocument;
  try {
    const widgets = (doc.loadPage(0) as import("mupdf").PDFPage).getWidgets();
    expect(widgets.find((w) => w.getName().includes("applicantaddress"))!.getValue()).toContain(
      "LOCKED EXAMPLE TRUST"
    );
  } finally {
    doc.destroy();
  }
  expect(errors).toEqual([]);
});
