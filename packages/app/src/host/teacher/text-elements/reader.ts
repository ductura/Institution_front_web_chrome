/** Read text elements when the live view cannot display a versioned work, including v2.
 * Verify the canonical bytes before showing any citation or footnote. */
import { liveDocumentDigest, teacherLivePublication } from "@/client/live-reader";
import { browserTransport, createApi, type ProtocolVersion } from "@/client/api";
import { verifyVersionedDocumentSnapshot } from "../../../../../editor-core/src/document/document/snapshot";
import type { VersionedDocument } from "../../../../../editor-core/src/document/document";

const PROTOCOL = "1" satisfies ProtocolVersion;

export type ElementsRead =
  | { kind: "document"; document: VersionedDocument }
  | { kind: "empty" | "signedOut" | "notFound" | "unavailable" };

export async function readVersionedDocument(documentId: string, fetcher: typeof browserTransport = browserTransport, baseUrl?: string): Promise<ElementsRead> {
  let status = 0;
  let etag: string | null = null;
  let published = false;
  let bytes: Uint8Array | null = null;
  const transport: typeof browserTransport = async (input, init) => {
    const response = await fetcher(input, { ...init, credentials: "same-origin", cache: "no-store" });
    status = response.status;
    etag = response.headers.get("etag");
    published = teacherLivePublication(response.headers) !== undefined;
    bytes = response.status === 200 ? new Uint8Array(await response.clone().arrayBuffer()) : null;
    return response;
  };
  try {
    const result = await createApi({ fetchImpl: transport, protocol: PROTOCOL, ...(baseUrl === undefined ? {} : { baseUrl }) })(
      "teacher.work.live.get", { params: { documentId }, query: undefined, body: undefined },
    );
    if (!result.ok) return { kind: status === 401 ? "signedOut" : status === 403 || status === 404 ? "notFound" : "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
  if (status === 204) return { kind: "empty" };
  const sum = liveDocumentDigest(etag);
  if (status !== 200 || !published || sum === null || bytes === null) return { kind: "unavailable" };
  const snapshot = await verifyVersionedDocumentSnapshot(bytes);
  return snapshot.ok && snapshot.sha256 === sum ? { kind: "document", document: snapshot.document } : { kind: "unavailable" };
}
