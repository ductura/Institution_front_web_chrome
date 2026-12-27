/**
 * Loading an image as a work attachment (E§3.3 Slika). The bytes go through
 * the client, never straight to a table; the document keeps only the
 * attachment id and the SHA-256 of the bytes (document v4 §5.2).
 *
 * The bytes go to `work.attachments.post` and are shown from
 * `work.attachments.get`, both through `createApi` (src/client/work-attachments.ts).
 * This module stays transport-free: a caller-supplied `post` sends the bytes and
 * returns what the server gave; `postViaApi` there builds that `post`.
 * The limits below are the server's (contract: png or jpeg, up to 5 MiB).
 */

import { isSourceId } from "@/domain/document/schema";
import { MAX_PICKED_BYTES, MAX_UPLOAD_BYTES, prepareImage, type ImageIO } from "./image-downscale";
import { withoutMetadata } from "./strip-metadata";

/** What may be picked (ED-OGL-4); the browser scales and encodes it as png or jpeg first (image-downscale.ts). */
export const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export const MAX_PICKED_IMAGE_BYTES = MAX_PICKED_BYTES;
/** What the server takes (contract: png or jpeg, up to 5 MiB). */
export const MAX_IMAGE_BYTES = MAX_UPLOAD_BYTES;

/** `attachmentSha256`, when the server states it, must equal the hash of the bytes sent. */
export type AttachmentAnswer = { readonly attachmentId: string; readonly attachmentSha256?: string };
export type PostAttachment = (upload: { bytes: Uint8Array; type: string; sha256: string }) => Promise<AttachmentAnswer>;
export type Uploaded = { attachmentId: string; attachmentSha256: string };
/** `tooLarge`: the picked file is over 12 MB; `decode`: the browser cannot read it; `size`: over the server's 5 MiB even after scaling. */
export type UploadFailure = "type" | "empty" | "tooLarge" | "decode" | "size" | "send";

/** A refusal the server named (too big, wrong type); a `post` throws it so the student reads the cause, not just "send". */
export class AttachmentRefused extends Error {
  constructor(readonly reason: "size" | "type") {
    super(`attachment_${reason}`);
  }
}


export function checkFile(file: { type: string; size: number }): UploadFailure | null {
  if (!(ACCEPTED_TYPES as readonly string[]).includes(file.type)) return "type";
  if (file.size === 0) return "empty";
  if (file.size > MAX_PICKED_IMAGE_BYTES) return "tooLarge";
  return null;
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", copy));
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

export type UploadResult = { ok: true; value: Uploaded } | { ok: false; reason: UploadFailure };

/** The bytes of one picture as they will be sent, with the hash the server will compute for them. */
export type Ready = { readonly bytes: Uint8Array; readonly type: string; readonly sha256: string };

export async function prepareUpload(file: Blob, io?: ImageIO): Promise<{ ok: true; value: Ready } | { ok: false; reason: UploadFailure }> {
  const bad = checkFile(file);
  if (bad) return { ok: false, reason: bad };
  try {
    const prepared = await prepareImage(file, io);
    if (prepared.kind === "failed") return { ok: false, reason: prepared.reason };
    let bytes: Uint8Array;
    let type: string = file.type;
    if (prepared.kind === "encoded") {
      // Drawn and encoded again in the browser: no Exif/GPS/text metadata is left, and the result is png or jpeg.
      bytes = prepared.bytes;
      type = prepared.type;
    } else {
      const original = new Uint8Array(await file.arrayBuffer());
      // The server stores the image without Exif/GPS/text metadata (#692) and hashes those bytes; do the same first so the hashes agree.
      bytes = withoutMetadata(original, file.type) ?? original;
    }
    return { ok: true, value: { bytes, type, sha256: await sha256Hex(bytes) } };
  } catch {
    return { ok: false, reason: "send" };
  }
}

export async function sendImage({ bytes, type, sha256 }: Ready, post: PostAttachment): Promise<UploadResult> {
  try {
    const answer = await post({ bytes, type, sha256 });
    if (!isSourceId(answer.attachmentId) || (answer.attachmentSha256 !== undefined && answer.attachmentSha256 !== sha256)) return { ok: false, reason: "send" };
    return { ok: true, value: { attachmentId: answer.attachmentId, attachmentSha256: sha256 } };
  } catch (error) {
    if (error instanceof AttachmentRefused) return { ok: false, reason: error.reason };
    return { ok: false, reason: "send" };
  }
}

export async function uploadImage(file: Blob, post: PostAttachment, io?: ImageIO): Promise<UploadResult> {
  const ready = await prepareUpload(file, io);
  return ready.ok ? sendImage(ready.value, post) : ready;
}
