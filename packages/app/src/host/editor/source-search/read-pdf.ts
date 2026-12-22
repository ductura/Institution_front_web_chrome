/** The text of a PDF the student picked, read on the device; the file and its text are never sent anywhere. */
import { liveDeps } from "@/components/editor/sources/proofs/proofs-deps";
import type { PdfPages } from "@/components/editor/sources/proofs/pdf-pages";
import { pageText, pdfPage, type PdfDoc, type PdfPageText } from "./search-model";

export type PdfOpener = (bytes: ArrayBuffer) => Promise<PdfPages>;
// pdf.js is loaded only when a PDF is picked (proofs-deps.ts); the document id is not used to open a file.
export const openWithPdfJs: PdfOpener = (bytes) => liveDeps("").openPdf(bytes);

/** As SEARCH_MAX of pdf-pages.ts; a value import from there would load pdf.js with the panel. */
export const PAGES_MAX = 600;

export const pdfKey = (file: File) => JSON.stringify([file.name, file.size, file.lastModified]);

/** Reads at most PAGES_MAX pages; null when `stopped` says the reading is no longer wanted. */
export async function readPdf(file: File, open: PdfOpener, stopped: () => boolean): Promise<PdfDoc | null> {
  const pdf = await open(await file.arrayBuffer());
  try {
    const pages: PdfPageText[] = [];
    for (let n = 1; n <= Math.min(pdf.count, PAGES_MAX); n++) {
      if (stopped()) return null;
      pages.push(pdfPage(n, pageText(await pdf.text(n))));
    }
    return { key: pdfKey(file), file, count: pdf.count, pages };
  } finally {
    await pdf.close();
  }
}
