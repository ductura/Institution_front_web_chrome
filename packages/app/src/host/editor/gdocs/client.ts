// WEB-GDOCS: the three Google Docs routes (Institution_server API 1.305.0, `server/http/gdocs`): whether the
// feature is on, the consent page, and the export of one work. Every call goes through createApi with the
// generated contract; an answer of an unknown shape is "unavailable", never a link to open.
import { createApi } from "../../../../../../src/client/api";

type Api = ReturnType<typeof createApi>;

export type GdocsFailure = {
  readonly kind: "signedOut" | "forbidden" | "notFound" | "notConnected" | "disabled" | "tooLarge" | "invalid" | "unavailable";
};
export type GdocsStatus = { readonly kind: "status"; readonly enabled: boolean; readonly connected: boolean } | GdocsFailure;
export type GdocsConsent = { readonly kind: "consent"; readonly authorizationUrl: string } | GdocsFailure;
export type GdocsExport = { readonly kind: "exported"; readonly documentUrl: string; readonly revision: number } | GdocsFailure;

const GOOGLE_DOCUMENT = /^https:\/\/docs\.google\.com\/document\/d\/[A-Za-z0-9_-]{10,256}\/edit$/;
const HTTPS = /^https:\/\//;

function failure(result: { readonly status: number; readonly code?: string }): GdocsFailure {
  if (result.status === 401) return { kind: "signedOut" };
  if (result.status === 403) return { kind: "forbidden" };
  if (result.status === 404) return { kind: "notFound" };
  if (result.status === 409 || result.code === "cloud_not_connected") return { kind: "notConnected" };
  if (result.status === 413) return { kind: "tooLarge" };
  if (result.status === 422) return { kind: "invalid" };
  if (result.code === "gdocs_disabled") return { kind: "disabled" };
  return { kind: "unavailable" };
}

/** Whether the buttons are shown (`enabled`) and whether this student already connected a Google account. */
export async function readGdocsStatus(call: Api = createApi()): Promise<GdocsStatus> {
  try {
    const result = await call("gdocs.status.get", { params: undefined, query: undefined, body: undefined });
    if (!result.ok) return failure(result);
    const { enabled, connected } = result.body;
    if (typeof enabled !== "boolean" || typeof connected !== "boolean") return { kind: "unavailable" };
    return { kind: "status", enabled, connected };
  } catch {
    return { kind: "unavailable" };
  }
}

/** Google's consent page; Google returns the browser to `returnPath` (a path of this site). */
export async function connectGdocs(returnPath: string, call: Api = createApi()): Promise<GdocsConsent> {
  try {
    const result = await call("gdocs.connect.post", { params: undefined, query: undefined, body: { returnPath } });
    if (!result.ok) return failure(result);
    if (!HTTPS.test(result.body.authorizationUrl)) return { kind: "unavailable" };
    return { kind: "consent", authorizationUrl: result.body.authorizationUrl };
  } catch {
    return { kind: "unavailable" };
  }
}

/** Sends the work (its last saved revision) to the student's Drive as a new Google document. */
export async function exportToGdocs(documentId: string, call: Api = createApi()): Promise<GdocsExport> {
  try {
    const result = await call("work.gdocs-export.post", { params: { documentId }, query: undefined, body: {} });
    if (!result.ok) return failure(result);
    const { documentUrl, revision } = result.body;
    if (!GOOGLE_DOCUMENT.test(documentUrl) || !Number.isInteger(revision)) return { kind: "unavailable" };
    return { kind: "exported", documentUrl, revision };
  } catch {
    return { kind: "unavailable" };
  }
}
