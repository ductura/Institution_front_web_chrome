// R-94: whether a file in the reader's hands is the submitted work. The browser computes the SHA-256
// and asks work.submitted-file.get; the file itself never leaves the device. The text of the found
// revision comes from the reads the provenance map uses: work.version.get for the owner and the mentor,
// teacher.work.submission-version.get for a course teacher.
import { createApi, type ApiOptions } from "./api";

export type SubmittedFile =
  | { readonly kind: "found"; readonly revision: number; readonly document: string }
  | { readonly kind: "otherFile" | "signedOut" | "notFound" | "unavailable" };

const failed = (status: number): SubmittedFile =>
  ({ kind: status === 401 ? "signedOut" : status === 404 ? "notFound" : "unavailable" });

export async function sha256Hex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function findSubmittedFile(documentId: string, bytes: Uint8Array<ArrayBuffer>, options?: ApiOptions): Promise<SubmittedFile> {
  const call = createApi(options);
  try {
    const fileHash = await sha256Hex(bytes);
    const file = await call("work.submitted-file.get", { params: { documentId, fileHash }, query: undefined, body: undefined });
    if (!file.ok) return file.status === 404 && file.reason === "other_file" ? { kind: "otherFile" } : failed(file.status);
    const { revision } = file.body;
    const params = { documentId, revision: String(revision) };
    const own = await call("work.version.get", { params, query: {}, body: undefined });
    if (own.ok) {
      return "document" in own.body && own.body.revision === revision
        ? { kind: "found", revision, document: own.body.document } : { kind: "unavailable" };
    }
    if (own.status !== 404) return failed(own.status);
    const submitted = await call("teacher.work.submission-version.get", { params, query: undefined, body: undefined });
    if (!submitted.ok) return failed(submitted.status);
    return submitted.body.revision === revision
      ? { kind: "found", revision, document: submitted.body.document } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}
