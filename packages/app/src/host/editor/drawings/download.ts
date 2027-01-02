// WEB-PRILOG-CRTEZ-VERZIJE: the bytes of one version. The original (the DWG) comes from work.work-drawing-file.get and the
// preview image from work.work-drawing-preview.get; the server verified both. The browser checks them once more against
// the version's size and SHA-256, and neither saves nor shows anything that does not match.
import { downloadBlob } from "../../../../../../src/components/editor/EarlierDraft";

import { fitsToDraw } from "../image/image-size";
import { bytesOf, sha256Hex, type Version } from "./model";
import type { BytesRead } from "./port";

export type SaveOutcome = "saved" | "signedOut" | "mismatch" | "failed";
export type Save = (blob: Blob, fileName: string) => void;

/** Saves the original only when the answer is the version that was asked for and its bytes match that version. */
export async function saveOriginal(read: BytesRead, asked: Version, save: Save = downloadBlob, current: () => boolean = () => true): Promise<SaveOutcome> {
  if (read.kind === "signedOut") return "signedOut";
  if (read.kind !== "ok") return "failed";
  if (read.version.versionId !== asked.versionId) return "mismatch";
  const bytes = bytesOf(read.base64);
  if (bytes === null || bytes.length !== asked.file.byteSize) return "mismatch";
  const digest = await sha256Hex(bytes);
  if (digest === null || !current()) return "failed";
  if (digest !== asked.file.sha256) return "mismatch";
  try {
    save(new Blob([new Uint8Array(bytes)], { type: asked.file.mediaType }), asked.file.fileName);
    return "saved";
  } catch {
    return "failed";
  }
}

/** What the picture of a version is checked against. */
type Pictured = Pick<Version, "versionId"> & { readonly preview: Pick<Version["preview"], "mediaType" | "byteSize" | "sha256"> };

/** Only a PNG is drawn in the page. An SVG is somebody else's document and a PDF needs a reader; both stay in the original. */
export const drawable = (version: Pick<Pictured, "preview">): boolean => version.preview.mediaType === "image/png";

/** The PNG of the preview, only when its bytes match the version that was asked for and its size may be decoded; otherwise null. */
export async function previewImage(read: BytesRead, asked: Pictured): Promise<Blob | null> {
  if (read.kind !== "ok" || !drawable(asked) || read.version.versionId !== asked.versionId) return null;
  const bytes = bytesOf(read.base64);
  if (bytes === null || bytes.length !== asked.preview.byteSize) return null;
  if ((await sha256Hex(bytes)) !== asked.preview.sha256 || !fitsToDraw(bytes)) return null;
  return new Blob([new Uint8Array(bytes)], { type: "image/png" });
}
