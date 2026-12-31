/**
 * F4-NAS-R20-RUTA, ARH-E3: the teacher's read of a revision a student submitted, through the teacher route
 * `teacher.work.submission-version.get` (not the owner route `work.version.get`). It opens the live submission and
 * the earlier ones (`current: false`). The route answers 404 for a work the caller may not read and a revision it
 * does not serve as a submission, so "notFound" here covers all of them. The document is shown only when its bytes are the exact canonical
 * document of a known version (v1 to v5); anything else is "unavailable", never shown in part.
 */
import { createApi } from "@/client/api";
import type { CanonicalDocumentV4Plus, VersionedDocument } from "../../../../../editor-core/src/document/document";
import { verifyDocumentSnapshotV4, verifyDocumentSnapshotV5, verifyVersionedDocumentSnapshot } from "../../../../../editor-core/src/document/document/snapshot";
import type { ElementsRead } from "../text-elements/reader";

type Call = ReturnType<typeof createApi>;

export type SubmittedRead =
  | { kind: "document"; document: VersionedDocument | CanonicalDocumentV4Plus }
  | Exclude<ElementsRead, { kind: "document" }>;

export async function readSubmittedVersion(documentId: string, revision: number, call: Call = createApi()): Promise<SubmittedRead> {
  if (!Number.isSafeInteger(revision) || revision < 1) return { kind: "unavailable" };
  try {
    const one = await call("teacher.work.submission-version.get", { params: { documentId, revision: String(revision) }, query: undefined, body: undefined });
    if (!one.ok) return { kind: one.status === 401 ? "signedOut" : one.status === 404 ? "notFound" : "unavailable" };
    if (one.body.revision !== revision) return { kind: "unavailable" };
    const bytes = new TextEncoder().encode(one.body.document);
    // Each check takes its own versions only; the editor saves new works as v5.
    for (const verify of [verifyDocumentSnapshotV5, verifyDocumentSnapshotV4, verifyVersionedDocumentSnapshot]) {
      const snapshot = await verify(bytes);
      if (snapshot.ok) return { kind: "document", document: snapshot.document };
    }
    return { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}
