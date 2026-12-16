import { initializeForm, serializeForm } from "./form";
import { prefillConfig } from "./prefill-config";
import { renderPDF, generateFilename } from "./pdf";
import { initializeBatch } from "./batch-ui";
export type { NFAFormData } from "./types";
window.PREFILL_CONFIG = prefillConfig;
initializeForm();
export function download(bytes: Uint8Array, name: string, type: string): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
window.generatePDF = async () => {
  try {
    const data =
      typeof window.serializeForm === "function" ? window.serializeForm() : serializeForm(true);
    download(await renderPDF(data), generateFilename(data), "application/pdf");
  } catch {
    alert("Unable to generate PDF. Review the form and try again.");
  }
};
initializeBatch(download);
