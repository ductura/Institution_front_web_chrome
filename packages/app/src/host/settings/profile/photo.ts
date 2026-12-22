import { createApi, type ApiOptions } from "@/client/api";
import { writeOutcome } from "../../shared/actions/write-outcome";

/** The limits of the contract (me.profile-photo.put): PNG or JPEG, at most 2 MiB; the server also checks the pixels. */
export const PHOTO_MEDIA_TYPES = ["image/png", "image/jpeg"] as const;
export const PHOTO_MAX_BYTES = 2_097_152;

export type ProfilePhoto = { readonly url: string; readonly updatedAt: string };
export type PhotoRead =
  | { readonly kind: "ready"; readonly photo: ProfilePhoto | null }
  | { readonly kind: "signedOut" | "unavailable" };
export type PhotoSave =
  | { readonly kind: "saved"; readonly photo: ProfilePhoto }
  /** `unconfirmed`: the server gave no usable answer, so the photo may have been written. */
  | { readonly kind: "signedOut" | "refused" | "failed" | "unconfirmed" };
export type PhotoRemove = { readonly kind: "removed" | "signedOut" | "failed" | "unconfirmed" };

export type PhotoPort = {
  readonly read: () => Promise<PhotoRead>;
  /** `imageBase64` is the file's bytes in base64, without a data: prefix. */
  readonly save: (imageBase64: string) => Promise<PhotoSave>;
  readonly remove: () => Promise<PhotoRemove>;
};

/** Why a chosen file is not sent at all: the words of the picture are checked before any bytes leave the browser. */
export type FileProblem = "notAnImage" | "tooLarge";

export function checkFile(file: { readonly type: string; readonly size: number }): FileProblem | null {
  if (!PHOTO_MEDIA_TYPES.some((type) => type === file.type) || file.size <= 0) return "notAnImage";
  return file.size > PHOTO_MAX_BYTES ? "tooLarge" : null;
}

/** The bytes as base64, in slices so a 2 MiB picture does not overflow the argument list of fromCharCode. */
export function toBase64(bytes: Uint8Array): string {
  let text = "";
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(text);
}

/** A photo the contract declares: its address is the server's own and nothing else (a mark of another host never reaches an img). */
export function photoOf(value: unknown): ProfilePhoto | null | undefined {
  if (value === null) return null;
  if (typeof value !== "object" || value === undefined) return undefined;
  const { url, updatedAt } = value as { url?: unknown; updatedAt?: unknown };
  if (typeof url !== "string" || !/^\/api\/v1\/me\/profile-photo\/[0-9a-f]{64}$/.test(url) || typeof updatedAt !== "string") return undefined;
  return { url, updatedAt };
}

export function photoPort(options?: ApiOptions): PhotoPort {
  const none = { params: undefined, query: undefined } as const;
  return {
    async read() {
      try {
        const answer = await createApi(options)("me.profile-photo.get", { params: undefined, query: {}, body: undefined });
        if (answer.ok) {
          const photo = photoOf(answer.body.photo);
          return photo === undefined ? { kind: "unavailable" } : { kind: "ready", photo };
        }
        return answer.status === 401 ? { kind: "signedOut" } : { kind: "unavailable" };
      } catch {
        return { kind: "unavailable" };
      }
    },
    async save(imageBase64) {
      try {
        const answer = await createApi(options)("me.profile-photo.put", { ...none, body: { imageBase64 } });
        if (answer.ok) {
          const photo = photoOf(answer.body.photo);
          return photo === undefined || photo === null ? { kind: "unconfirmed" } : { kind: "saved", photo };
        }
        if (writeOutcome(answer).kind === "unconfirmed") return { kind: "unconfirmed" };
        if (answer.status === 401) return { kind: "signedOut" };
        return answer.status === 422 || answer.status === 413 ? { kind: "refused" } : { kind: "failed" };
      } catch {
        return { kind: "unconfirmed" };
      }
    },
    async remove() {
      try {
        const answer = await createApi(options)("me.profile-photo.delete", { ...none, body: undefined });
        if (answer.ok) return { kind: "removed" };
        if (writeOutcome(answer).kind === "unconfirmed") return { kind: "unconfirmed" };
        return answer.status === 401 ? { kind: "signedOut" } : { kind: "failed" };
      } catch {
        return { kind: "unconfirmed" };
      }
    },
  };
}
