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
  uncited?: string,
): Promise<WorkDocxResult> {
  // ED-POB-106: the route with the uncited sources takes no `format`.
  const [path, query] = uncited === undefined
    ? ["export", new URLSearchParams({ format: "docx", versionId })]
    : ["export/with-uncited", new URLSearchParams({ uncited, versionId })];
  const response = await request(`${SERVER_PREFIX}works/${encodeURIComponent(documentId)}/${path}?${query}`, {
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

/**
 * ED-POB-106: the PDF of a work with uncited sources in its literature (API 1.497.0, not yet in the generated
 * contract). The answer is read by the same checks as work.export-pdf.get.
 */
export async function requestUncitedPdf(assignmentId: string, documentId: string, uncited: string, request = browserTransport) {
  const query = new URLSearchParams({ uncited });
  const response = await request(
    `${SERVER_PREFIX}assignments/${encodeURIComponent(assignmentId)}/works/${encodeURIComponent(documentId)}/export/pdf/with-uncited?${query}`,
    { method: "GET", headers: { Accept: "application/json" }, credentials: "same-origin", cache: "no-store", redirect: "error" },
  );
  if (!response.ok) return { ok: false as const, status: response.status };
  return { ok: true as const, status: response.status, body: (await response.json()) as unknown };
}
