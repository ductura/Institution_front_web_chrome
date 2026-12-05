import { browserTransport, SERVER_PREFIX } from "./api";

export type WorkDocxResult =
  | { ok: true; blob: Blob; snapshotSha256: string }
  | { ok: false; reason: "signedOut" | "notFound" | "invalidRequest" | "unavailable" | "downloadFailed" };

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export async function requestWorkDocx(
  documentId: string,
  versionId: string,
  signal: AbortSignal,
  request = browserTransport,
): Promise<WorkDocxResult> {
  const query = new URLSearchParams({ format: "docx", versionId });
  const response = await request(`${SERVER_PREFIX}works/${encodeURIComponent(documentId)}/export?${query}`, {
    method: "GET",
    headers: { Accept: DOCX },
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    signal,
  });

  if (response.status === 401) return { ok: false, reason: "signedOut" };
  if (response.status === 404) return { ok: false, reason: "notFound" };
  if (response.status === 422) return { ok: false, reason: "invalidRequest" };
  if (response.status === 503) return { ok: false, reason: "unavailable" };
  const snapshotSha256 = response.headers.get("X-Export-Snapshot-Sha256");
  const contentType = response.headers.get("Content-Type")?.split(";", 1)[0]?.trim().toLowerCase();
  if (!response.ok || contentType !== DOCX || !snapshotSha256 || !/^[a-f0-9]{64}$/i.test(snapshotSha256)) {
    return { ok: false, reason: "downloadFailed" };
  }

  return { ok: true, blob: await response.blob(), snapshotSha256 };
}
