// WEB-PRILOG-CRTEZ-VERZIJE: saving the original of one version (the DWG). The bytes come from work.work-drawing-file.get
// (the server verified them); the browser checks them once more against the version's SHA-256 and saves nothing that
// does not match.
import { imageAddress } from "../../../../../../src/client/image-preview.ts";
import { downloadBlob } from "../../../../../../src/components/editor/EarlierDraft";

import { bytesOf, sha256Hex } from "./model";
import type { BytesRead } from "./port";

export type SaveOutcome = "saved" | "signedOut" | "mismatch" | "failed";
export type Save = (blob: Blob, fileName: string) => void;

export async function saveOriginal(read: BytesRead, save: Save = downloadBlob): Promise<SaveOutcome> {
  if (read.kind === "signedOut") return "signedOut";
  if (read.kind !== "ok") return "failed";
  const bytes = bytesOf(read.base64);
  if (bytes === null || bytes.length !== read.version.file.byteSize) return "mismatch";
  const digest = await sha256Hex(bytes);
  if (digest === null) return "failed";
  if (digest !== read.version.file.sha256) return "mismatch";
  try {
    save(new Blob([new Uint8Array(bytes)], { type: read.version.file.mediaType }), read.version.file.fileName);
    return "saved";
  } catch {
    return "failed";
  }
}

/** The preview as an address for an <img>, only when its bytes match the version's digest; otherwise null. */
export async function previewUrl(read: BytesRead): Promise<string | null> {
  if (read.kind !== "ok") return null;
  const bytes = bytesOf(read.base64);
  if (bytes === null || bytes.length !== read.version.preview.byteSize) return null;
  if ((await sha256Hex(bytes)) !== read.version.preview.sha256) return null;
  return imageAddress(bytes, read.version.preview.mediaType);
}
