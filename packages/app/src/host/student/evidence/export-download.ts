// NF-S-EVID-IZVOZ-WEB: the student's own evidence of one work, as a ZIP, through student.evidence-export.get
// (NF-S-EVID-IZVOZ-SRV). The generated client keeps no body for a file answer, so this is one GET through the
// transport it is given, on the path the contract extract names (migrationFilePath). As with the PDF (PdfExport),
// the bytes count only when they are a ZIP of the contract's media type and their SHA-256 is the one the server named
// in x-content-sha256; an answer without that fingerprint, or with another one, is never a file.
import { migrationFilePath, type browserTransport } from "../../../../../../src/client/api";

import { sha256Hex } from "./log-crypto";

/** The shared browser transport, or a recorded one in tests. */
export type Transport = typeof browserTransport;

export type ExportDownload =
  | { readonly kind: "ready"; readonly bytes: Uint8Array<ArrayBuffer>; readonly sha256: string }
  | { readonly kind: "signed-out" }
  | { readonly kind: "not-found" }
  /** `reason` as the server sent it: a refusal for the second factor names it (IDN-6). */
  | { readonly kind: "forbidden"; readonly reason?: string }
  | { readonly kind: "mismatch" }
  | { readonly kind: "unavailable" };

/** The download name the server gives (content-disposition); the file is always saved under it. */
export const EXPORT_FILE_NAME = "evidencija-rada.zip";

const SHA256 = /^[0-9a-f]{64}$/;

/** The reason in the body of a 403; an unreadable body has none. */
async function forbidden(response: Response): Promise<ExportDownload> {
  try {
    const body: unknown = await response.json();
    if (typeof body === "object" && body !== null && "reason" in body && typeof body.reason === "string") return { kind: "forbidden", reason: body.reason };
  } catch { /* no reason to read */ }
  return { kind: "forbidden" };
}

function failure(status: number): ExportDownload {
  if (status === 401) return { kind: "signed-out" };
  if (status === 404) return { kind: "not-found" };
  return { kind: "unavailable" };
}

/** Reads the evidence export of one work. Any answer the contract does not give is "unavailable". */
export async function readEvidenceExport(transport: Transport, documentId: string, signal?: AbortSignal): Promise<ExportDownload> {
  const path = migrationFilePath("student.evidence-export.get", { documentId });
  // A document id the contract refuses names no work of the student's (as the server's own 404).
  if (path === null) return { kind: "not-found" };
  let response: Response;
  try {
    response = await transport(new URL(path, globalThis.location.origin), {
      method: "GET", credentials: "same-origin", cache: "no-store", redirect: "error", signal,
    });
  } catch {
    return { kind: "unavailable" };
  }
  if (response.status === 403) return forbidden(response);
  if (response.status !== 200) return failure(response.status);
  if (!(response.headers.get("content-type") ?? "").toLowerCase().startsWith("application/zip")) return { kind: "unavailable" };
  const named = response.headers.get("x-content-sha256");
  if (named === null || !SHA256.test(named)) return { kind: "unavailable" };
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = new Uint8Array(await response.arrayBuffer());
  } catch {
    return { kind: "unavailable" };
  }
  if (bytes.byteLength < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) return { kind: "unavailable" };
  if ((await sha256Hex(bytes)) !== named) return { kind: "mismatch" };
  return { kind: "ready", bytes, sha256: named };
}
