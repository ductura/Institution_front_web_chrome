/** ED-POB-168: the text of one source the student picked, read on the device; the file and its text are never sent anywhere. */
import { acceptPdf } from "../pdf-reader/reader-model";
import { openWithPdfJs, readPdf, type PdfOpener } from "../source-search/read-pdf";
import { LEKTA, MAX_FILE_MB, readable } from "../../lekta/izvori/model";
import type { SourceText } from "./places";

export type SourceFailure = "unsupported" | "tooBig" | "openFailed" | "noText";
/** `pages` is every page of a PDF; when more than the parts read, the list says so. */
export type OwnSource = SourceText & { readonly read: number; readonly pages: number | null };
export type ReadResult = { readonly ok: true; readonly source: OwnSource } | { readonly ok: false; readonly reason: SourceFailure };

export const sourceKey = (file: File) => JSON.stringify([file.name, file.size, file.lastModified]);
export const ACCEPT = ".pdf,.docx,.txt,.md,application/pdf";

/** Null when `stopped` says the reading is no longer wanted. */
export async function readSource(file: File, stopped: () => boolean, open: PdfOpener = openWithPdfJs): Promise<ReadResult | null> {
  const key = sourceKey(file);
  const pdf = acceptPdf(file);
  if (pdf === "tooBig") return { ok: false, reason: "tooBig" };
  if (pdf === "notPdf" && !readable(file.name)) return { ok: false, reason: "unsupported" };
  if (pdf === "notPdf" && file.size > MAX_FILE_MB * 1024 * 1024) return { ok: false, reason: "tooBig" };
  try {
    let source: OwnSource;
    if (pdf === "ok") {
      const doc = await readPdf(file, open, stopped);
      if (doc === null) return null;
      source = { key, name: file.name, unit: "page", read: doc.pages.length, pages: doc.count,
        parts: doc.pages.filter((p) => p.text.trim() !== "").map((p) => ({ n: p.page, text: p.text })) };
    } else {
      const parts = (await LEKTA.paragraphsOf(file)).map((p) => ({ n: p.index, text: p.text.normalize("NFC") }));
      source = { key, name: file.name, unit: "paragraph", read: parts.length, pages: null, parts };
    }
    return source.parts.length === 0 ? { ok: false, reason: "noText" } : { ok: true, source };
  } catch {
    return { ok: false, reason: "openFailed" };
  }
}
