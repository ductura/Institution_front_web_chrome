// WEB-PRILOZI-ISTR: saving one attachment. The bytes come from work.research-attachment.get (the server verified them);
// the browser checks them once more against the attachment's SHA-256 and saves nothing that does not match.
import { downloadBlob } from "../../../../../../src/components/editor/EarlierDraft";

import { bytesOf, sha256Hex } from "./model";
import type { FileRead } from "./port";

export type SaveOutcome = "saved" | "signedOut" | "mismatch" | "failed";

export type Save = (blob: Blob, fileName: string) => void;

/** The bytes of a read, checked against the digest of its attachment, handed to save; otherwise why not. */
export async function saveFile(read: FileRead, save: Save = downloadBlob): Promise<SaveOutcome> {
  if (read.kind === "signedOut") return "signedOut";
  if (read.kind !== "ok") return "failed";
  const bytes = bytesOf(read.contentBase64);
  if (bytes === null || bytes.length !== read.attachment.byteSize) return "mismatch";
  // No digest in this browser means the bytes cannot be checked, so nothing is saved.
  const digest = await sha256Hex(bytes);
  if (digest === null) return "failed";
  if (digest !== read.attachment.sha256) return "mismatch";
  try {
    save(new Blob([new Uint8Array(bytes)], { type: read.attachment.mediaType }), read.attachment.fileName);
    return "saved";
  } catch {
    return "failed";
  }
}
