import { createTemplate, validateWorkbook, generateBatch, type Validation } from "./batch";
import { renderPDF } from "./pdf";
import { SignatureManager } from "./signature";
import { batchPerson, signedBatch, validCertificationDate } from "./batch-signing";
import { previewSignature } from "./pdf-preview";

export function initializeBatch(
  download: (bytes: Uint8Array, name: string, type: string) => void
): void {
  const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const input = element<HTMLInputElement>("batch-file");
  const generate = element<HTMLButtonElement>("batch-generate");
  const status = element<HTMLElement>("batch-status");
  const clear = element<HTMLButtonElement>("batch-clear");
  const sign = element<HTMLInputElement>("batch-sign");
  const panel = element<HTMLElement>("batch-signing-panel");
  const controls = element<HTMLFieldSetElement>("batch-signing-controls");
  const date = element<HTMLInputElement>("batch-signature-date");
  const preview = element<HTMLButtonElement>("batch-preview");
  const confirmation = element<HTMLInputElement>("batch-signature-confirm");
  const previewArea = element<HTMLElement>("batch-signature-preview");
  const drawing = element<HTMLCanvasElement>("batch-signature");
  const canvases = [
    element<HTMLCanvasElement>("batch-preview-atf"),
    element<HTMLCanvasElement>("batch-preview-cleo"),
  ];
  const signature = new SignatureManager("batch-signature", "batch-signature-render");
  let result: Validation | null = null;
  let revision = 0;
  let previewRevision = -1;
  let busy = false;
  let template: Promise<ArrayBuffer> | null = null;
  const getTemplate = () =>
    (template ??= fetch(
      new URL(
        "./f_5320.23_national_firearms_act_nfa_responsible_person_questionnaire.pdf",
        document.baseURI
      )
    )
      .then((response) => {
        if (!response.ok) throw new Error("Template unavailable");
        return response.arrayBuffer();
      })
      .catch((error) => {
        template = null;
        throw error;
      }));
  const ready = () => Boolean(result && !result.issues.length && result.requests.length);
  const eligible = () =>
    ready() &&
    Boolean(result && batchPerson(result)) &&
    validCertificationDate(date.value) &&
    !signature.isEmpty();
  const update = () => {
    panel.hidden = !sign.checked;
    preview.disabled = busy || !eligible();
    confirmation.disabled = busy || previewRevision !== revision;
    generate.disabled =
      busy ||
      !ready() ||
      (sign.checked && (!eligible() || previewRevision !== revision || !confirmation.checked));
    generate.textContent = sign.checked ? "Generate signed ATF/CLEO ZIP" : "Generate PDF ZIP";
    element("batch-person").textContent =
      result && batchPerson(result)
        ? `Responsible person: ${batchPerson(result)}. Applies to ${result.requests.length} items and both ATF/CLEO copies.`
        : "Signing requires a valid batch for one responsible person. Use a separate batch for each person.";
    input.disabled = busy;
    clear.disabled = busy;
    controls.disabled = busy;
    drawing.style.pointerEvents = busy ? "none" : "auto";
  };
  const invalidate = () => {
    revision++;
    previewRevision = -1;
    confirmation.checked = false;
    previewArea.hidden = true;
    for (const canvas of canvases) canvas.width = 0;
    update();
  };
  const clearSigning = () => {
    signature.clear();
    date.value = "";
    sign.checked = false;
    invalidate();
  };
  clear.addEventListener("click", () => {
    result = null;
    input.value = "";
    clearSigning();
    status.textContent = "Batch and signature cleared.";
  });
  sign.addEventListener("change", () => {
    if (!sign.checked) {
      clearSigning();
      return;
    }
    if (!date.value) {
      const today = new Date();
      date.value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    }
    invalidate();
  });
  date.addEventListener("input", invalidate);
  drawing.addEventListener("signaturechange", invalidate);
  drawing.addEventListener("mousedown", invalidate);
  drawing.addEventListener("touchstart", invalidate, { passive: true });
  confirmation.addEventListener("change", update);
  element("batch-signature-undo").addEventListener("click", () => signature.undo());
  element("batch-signature-clear").addEventListener("click", () => signature.clear());
  element("batch-template").addEventListener("click", async () => {
    try {
      download(
        await createTemplate(),
        "5320.23-batch-template.xlsx",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
    } catch {
      status.textContent = "Unable to create template.";
    }
  });
  input.addEventListener("change", async () => {
    result = null;
    clearSigning();
    const token = revision;
    const file = input.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".xlsx") || file.size > 10 * 1024 * 1024) {
      status.textContent = "Select an XLSX file smaller than 10 MB.";
      return;
    }
    status.textContent = "Validating locally…";
    try {
      const parsed = await validateWorkbook(await file.arrayBuffer());
      if (token !== revision) return;
      result = parsed;
      status.textContent = parsed.issues.length
        ? parsed.issues.map((e) => `${e.sheet} row ${e.row}, ${e.field}: ${e.message}`).join("\n")
        : `${parsed.requests.length} forms validated. Generate unsigned drafts, or add your signature and review both previews first.`;
      update();
    } catch {
      if (token === revision)
        status.textContent = "Unable to read workbook. Use an unencrypted XLSX template.";
    }
  });
  preview.addEventListener("click", async () => {
    if (!eligible() || !result || busy) return;
    invalidate();
    const token = revision;
    busy = true;
    update();
    status.textContent = "Rendering signature and date previews locally…";
    try {
      const bytes = await renderPDF(
        {
          ...result.requests[0].data,
          signature: signature.serialize()!,
          certificationDate: date.value,
        },
        await getTemplate()
      );
      await previewSignature(bytes, canvases);
      if (token !== revision) return;
      previewRevision = revision;
      previewArea.hidden = false;
      element("batch-preview-details").textContent =
        `${result.requests.length} items for ${batchPerson(result)}. Certification date: ${date.value}. This replaces workbook certification dates in the signed PDFs only.`;
      status.textContent =
        "Review both placement previews, then confirm your signature and date to enable generation.";
    } catch {
      status.textContent = "Unable to render preview. No files generated; try again.";
    } finally {
      busy = false;
      update();
    }
  });
  generate.addEventListener("click", async () => {
    if (!result || generate.disabled || busy) return;
    const signing = sign.checked;
    const token = revision;
    const data = signing
      ? signedBatch(result, {
          signature: signature.serialize()!,
          certificationDate: date.value,
          reviewed: confirmation.checked && previewRevision === revision,
        })
      : result;
    busy = true;
    update();
    status.textContent = "Generating PDFs locally…";
    try {
      const blank = await getTemplate();
      const bytes = await generateBatch(data, (fields) => renderPDF(fields, blank), signing);
      if (token === revision) {
        download(
          bytes,
          signing ? "5320.23-signed-ATF-CLEO.zip" : "5320.23-batch.zip",
          "application/zip"
        );
        status.textContent = signing
          ? "Signed copies generated in separate ATF and CLEO folders. Review all PDFs and photograph requirements before manual submission."
          : "ZIP generated. Review every unsigned PDF, signature and photograph before manual submission.";
      }
    } catch {
      status.textContent = "Generation failed; no ZIP downloaded. Review the inputs and try again.";
    } finally {
      busy = false;
      update();
    }
  });
  update();
}
