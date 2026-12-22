/**
 * PASTE-IZVOR: where a paste came from, as the editor reads the clipboard
 * (Institution_server docs/contracts/paste-source-v1.md). The clipboard's
 * types and HTML are read here for this one answer and dropped: no URL, title,
 * markup or text of the source leaves this file. It says where text came from,
 * never who wrote it.
 */

import type { EvidencePasteExternalV4 } from "../document/forensics/evidence-segment-v2";

/** The editor's own clipboard record: the id of the copied-from document and nothing else. */
export const DUCTURA_CLIPBOARD_TYPE = "application/x-ductura-document";

export type PasteClaim =
  | { readonly kind: "ductura-document"; readonly refId: string }
  | { readonly kind: "external"; readonly external: EvidencePasteExternalV4 };

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

// The trace a word processor leaves in its HTML: Office namespaces, ProgId, mso- styles, a generator meta.
const WORD_TRACE = new RegExp([
  "urn:schemas-microsoft-com:office:word",
  "Word\\.Document",
  "<[^>]+\\sstyle\\s*=\\s*(?:\"[^\"]*\\bmso-|'[^']*\\bmso-)",
  "<style\\b[^>]*>(?:(?!</style)[\\s\\S])*?\\bmso-",
  "<meta\\b[^>]*\\bname\\s*=\\s*[\"']?generator\\b[^>]*(?:LibreOffice|OpenOffice|Microsoft Word)",
].join("|"), "i");

type ClipboardRead = Pick<DataTransfer, "getData">;

/** The claim of one paste; undefined when there is no clipboard to read. */
export function pasteClaimOf(data: ClipboardRead | null | undefined): PasteClaim | undefined {
  if (!data) return undefined;
  const refId = data.getData(DUCTURA_CLIPBOARD_TYPE);
  if (UUID_V4.test(refId)) return { kind: "ductura-document", refId };
  const html = data.getData("text/html");
  return { kind: "external", external: html === "" ? "other" : WORD_TRACE.test(html) ? "word" : "web" };
}

/**
 * Adds the editor's record to a copy or cut that the editor itself wrote into
 * the clipboard (`defaultPrevented`); a copy the browser did on its own is
 * left as it is. An id the evidence format would refuse is never written.
 */
export function markDucturaCopy(event: ClipboardEvent, documentId: string): void {
  if (!event.defaultPrevented || !UUID_V4.test(documentId)) return;
  event.clipboardData?.setData(DUCTURA_CLIPBOARD_TYPE, documentId);
}
