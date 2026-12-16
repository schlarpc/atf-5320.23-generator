import * as mupdf from "mupdf";

/** Display actual rendered PDF regions, never a separately positioned signature mockup. */
export async function previewSignature(
  bytes: Uint8Array,
  canvases: HTMLCanvasElement[]
): Promise<void> {
  const doc = mupdf.Document.openDocument(bytes, "application/pdf") as mupdf.PDFDocument;
  try {
    for (const [i, pageIndex] of [1, 3].entries()) {
      const page = doc.loadPage(pageIndex) as mupdf.PDFPage;
      const field = page.getWidgets().find((w) => w.getFieldType() === "signature");
      if (!field) throw new Error("Signature field not found");
      const rect = field.getRect();
      const bounds = page.getBounds();
      const scale = 2;
      const pixmap = page.toPixmap(
        mupdf.Matrix.scale(scale, scale),
        mupdf.ColorSpace.DeviceRGB,
        false,
        true
      );
      try {
        const png = pixmap.asPNG();
        const bitmap = await createImageBitmap(new Blob([png as BlobPart], { type: "image/png" }));
        try {
          // Include certification context, signature line, and the printed date.
          const top = Math.max(bounds[1], rect[1] - 52);
          const bottom = Math.min(bounds[3], rect[3] + 14);
          const canvas = canvases[i];
          canvas.width = Math.ceil((bounds[2] - bounds[0]) * scale);
          canvas.height = Math.ceil((bottom - top) * scale);
          const ctx = canvas.getContext("2d");
          if (!ctx) throw new Error("Canvas unavailable");
          ctx.drawImage(
            bitmap,
            0,
            (top - bounds[1]) * scale,
            canvas.width,
            canvas.height,
            0,
            0,
            canvas.width,
            canvas.height
          );
        } finally {
          bitmap.close();
        }
      } finally {
        pixmap.destroy();
        page.destroy();
      }
    }
  } finally {
    doc.destroy();
  }
}
