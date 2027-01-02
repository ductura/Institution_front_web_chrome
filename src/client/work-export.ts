import { workAttachmentName } from "./work-file-name";
import { browserTransport, SERVER_PREFIX } from "./api";

export type WorkDocxResult =
  | { ok: true; blob: Blob; snapshotSha256: string; fileName: string }
  | { ok: false; reason: "signedOut" | "notFound" | "invalidRequest" | "unavailable" | "downloadFailed" };

const CAPTION_LISTS = "tables,figures,listings,formulas";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export async function requestWorkDocx(
  documentId: string,
  versionId: string,
  signal: AbortSignal,
  request = browserTransport,
  uncited?: string,
  withoutHighlights?: boolean,
  lists?: boolean,
  owner = false,
): Promise<WorkDocxResult> {
  // ED-POB-106: the route with the uncited sources takes no `format`. ED-POB-115: the choice route takes both choices.
  // ED-POB-129: a list with nothing to count is left out by the server, so all four are asked. The route takes no
  // `highlights`: a file without the colors of the marker has no lists.
  const [path, query] = lists && !withoutHighlights
    ? ["export/with-lists", new URLSearchParams({ format: "docx", lists: CAPTION_LISTS, ...(uncited !== undefined && { uncited }), versionId })]
    : withoutHighlights
    ? ["export/choice", new URLSearchParams({ highlights: "none", ...(uncited !== undefined && { uncited }), versionId })]
    : uncited === undefined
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

  return { ok: true, blob: await response.blob(), snapshotSha256,
    fileName: owner ? workAttachmentName(response.headers.get("content-disposition"), "docx") : "rad.docx" };
}

/**
 * ED-POB-106: the PDF of a work with uncited sources in its literature (API 1.497.0, not yet in the generated
 * contract). The answer is read by the same checks as work.export-pdf.get.
 */
export function requestUncitedPdf(assignmentId: string, documentId: string, uncited: string, request = browserTransport) {
  return requestPdf(assignmentId, documentId, `with-uncited?${new URLSearchParams({ uncited })}`, request);
}

/** ED-POB-115: the same PDF without the colors of the marker (work.export-pdf-choice.get, not yet in the generated contract). */
export function requestPlainPdf(assignmentId: string, documentId: string, uncited: string | undefined, request = browserTransport) {
  return requestPdf(assignmentId, documentId, `choice?${new URLSearchParams({ highlights: "none", ...(uncited !== undefined && { uncited }) })}`, request);
}

async function requestPdf(assignmentId: string, documentId: string, tail: string, request: typeof browserTransport) {
  const response = await request(
    `${SERVER_PREFIX}assignments/${encodeURIComponent(assignmentId)}/works/${encodeURIComponent(documentId)}/export/pdf/${tail}`,
    { method: "GET", headers: { Accept: "application/json" }, credentials: "same-origin", cache: "no-store", redirect: "error" },
  );
  if (!response.ok) return { ok: false as const, status: response.status };
  return { ok: true as const, status: response.status, body: (await response.json()) as unknown };
}

/** Routes already seen to exist; a later window does not ask again. */
const offered = new Set<string>();
/**
 * Whether the server has an export route. A key the route does not know is refused (422) before the work is read,
 * so asking costs nothing; an older server has no such route and answers 404.
 */
async function offersRoute(route: "choice" | "with-lists", documentId: string, request: typeof browserTransport): Promise<boolean> {
  if (offered.has(route)) return true;
  try {
    const response = await request(`${SERVER_PREFIX}works/${encodeURIComponent(documentId)}/export/${route}?probe=1`, {
      method: "GET", credentials: "same-origin", cache: "no-store", redirect: "error",
    });
    if (response.status === 422) offered.add(route);
  } catch {
    return false;
  }
  return offered.has(route);
}

/** ED-POB-115: whether the server has the export choice. */
export const offersExportChoice = (documentId: string, request = browserTransport) => offersRoute("choice", documentId, request);

/** ED-POB-129: whether the server prints the lists of captions. */
export const offersExportLists = (documentId: string, request = browserTransport) => offersRoute("with-lists", documentId, request);
