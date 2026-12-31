// OS-3. CSV exports the first sheet. XLSX names one verified saved revision and checks both
// the canonical sheet digest and the separate RFC 9530 digest of the transferred workbook.
// A server older than the verified route answers it 404: the older route is then asked for the same revision,
// and only the sheet digest it already sends is checked.
import { SERVER_PREFIX, type browserTransport } from "../../../../../../src/client/api";

/** The shared browser transport, or a recorded one in tests. */
export type Transport = typeof browserTransport;

export type ExportKind = "csv" | "xlsx";

export type SheetVersion = { readonly kind: "verified"; readonly documentId: string; readonly revision: number; readonly snapshotSha256: string };
export type ReadVersion = (signal?: AbortSignal) => Promise<SheetVersion | { kind: "signed-out" | "not-found" | "unavailable" | "source-mismatch" }>;

export type ExportResult =
  | { readonly kind: "ready"; readonly bytes: Uint8Array<ArrayBuffer>; readonly mime: string; readonly sha256: string | null }
  | { readonly kind: "signed-out" }
  | { readonly kind: "not-found" }
  | { readonly kind: "invalid" }
  | { readonly kind: "source-mismatch" }
  | { readonly kind: "mismatch" }
  | { readonly kind: "not-a-file" }
  | { readonly kind: "unavailable" };

export const CSV_MIME = "text/csv";
export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** The paths of the two operations, as the contract names them. */
export const exportPath = (kind: ExportKind, documentId: string): string =>
  `${SERVER_PREFIX}works/${encodeURIComponent(documentId)}/export/${kind === "xlsx" ? "xlsx/verified" : "csv"}`;

const SHA256 = /^[0-9a-f]{64}$/;
const ZIP_MAGIC = [0x50, 0x4b, 3, 4];

function failure(status: number): ExportResult {
  if (status === 401) return { kind: "signed-out" };
  if (status === 404) return { kind: "not-found" };
  if (status === 422) return { kind: "invalid" };
  return { kind: "unavailable" };
}

/** Reads one export of one work. Check the source before issuing the workbook request. */
export async function readExport(
  transport: Transport, kind: ExportKind, documentId: string, signal?: AbortSignal, readVersion?: ReadVersion,
): Promise<ExportResult> {
  let response: Response;
  let expected: SheetVersion | undefined;
  let older = false;
  try {
    const url = new URL(exportPath(kind, documentId), globalThis.location.origin);
    if (kind === "xlsx") {
      if (!readVersion) return { kind: "source-mismatch" };
      const version = await readVersion(signal);
      if (version.kind !== "verified") return version;
      if (signal?.aborted || version.documentId !== documentId || !Number.isSafeInteger(version.revision) ||
          version.revision < 1 || !SHA256.test(version.snapshotSha256)) return { kind: "source-mismatch" };
      expected = version;
      url.searchParams.set("versionId", String(version.revision));
    }
    const request: RequestInit = { method: "GET", credentials: "same-origin", cache: "no-store", redirect: "error", signal };
    response = await transport(url, request);
    if (kind === "xlsx" && response.status === 404) {
      url.pathname = url.pathname.replace(/\/verified$/, "");
      older = true;
      response = await transport(url, request);
    }
  } catch {
    return { kind: "unavailable" };
  }
  if (response.status !== 200) return failure(response.status);
  const mime = kind === "csv" ? CSV_MIME : XLSX_MIME;
  if ((response.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase() !== mime) return { kind: "not-a-file" };
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = new Uint8Array(await response.arrayBuffer());
  } catch {
    return { kind: "unavailable" };
  }
  if (bytes.byteLength === 0) return { kind: "not-a-file" };
  if (kind === "xlsx" && !ZIP_MAGIC.every((b, i) => bytes[i] === b)) return { kind: "not-a-file" };
  if (kind === "csv") return { kind: "ready", bytes, mime, sha256: null };
  if (!expected || response.headers.get("x-export-sheet-sha256") !== expected.snapshotSha256) return { kind: "source-mismatch" };
  try {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    const content = `sha-256=:${btoa(String.fromCharCode(...digest))}:`;
    if (!older && response.headers.get("content-digest") !== content) return { kind: "mismatch" };
    const sha256 = Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
    return { kind: "ready", bytes, mime, sha256 };
  } catch {
    return { kind: "unavailable" };
  }
}

/** The download name: the title of the work with what a file name cannot hold replaced, then the extension. */
export function exportFileName(title: string | null, kind: ExportKind): string {
  const name = (title ?? "").trim().replace(/[<>:"/\\|?*\p{Cc}]/gu, "_").replace(/[. ]+$/u, "");
  return `${name || "tablica"}.${kind}`;
}
