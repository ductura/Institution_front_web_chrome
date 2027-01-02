// NTE-RS-1: the reads of "Sažetak rada na jednoj stranici", only through src/client (createApi and the generated contract):
//   teacher.work.live.get           the text, verified against its digest by the shared live reader (readTeacherLiveState)
//   teacher.work.get (+ receipt) the assignment of the work and, for a submitted work, the facts of the signed receipt (readFrame)
//   institution.assignment.get  the range of words the assignment asks for (readAssignmentVersion)
// The process summary itself comes from the N-10 page, which has already read it. Nothing is sent once the session has
// ended (`current`), and no function here throws.
import { readTeacherLiveState } from "../../../../../../src/client/live-reader";
import { readAssignmentVersion } from "../../../../../../src/client/teacher-assignment";
import { readFrame } from "../n06/read";
import type { Facts } from "../n06/model";
import type { LiveTextDocument } from "../../../../../../src/components/teacher/comment-place";
import type { WordRange } from "./model";

export type DocumentRead =
  | { readonly kind: "ready"; readonly document: LiveTextDocument }
  | { readonly kind: "empty" | "signedOut" | "notFound" | "unavailable" };

/** `range` null: the assignment was not read. `receipt` undefined: the work was not read; null: no signed receipt. */
export type ContextRead = { readonly range: WordRange | null; readonly receipt: Facts["receipt"] | undefined };

export interface WorkDigestPort {
  document(documentId: string): Promise<DocumentRead>;
  context(documentId: string): Promise<ContextRead>;
}

const UNREAD: ContextRead = { range: null, receipt: undefined };

export async function readDigestDocument(documentId: string, current: () => boolean): Promise<DocumentRead> {
  if (!current()) return { kind: "signedOut" };
  try {
    const read = await readTeacherLiveState(documentId, null);
    if (read.kind === "state") return { kind: "ready", document: read.document };
    // "unchanged" answers a hash this read never named: not a document.
    return read.kind === "unchanged" ? { kind: "unavailable" } : { kind: read.kind };
  } catch {
    return { kind: "unavailable" };
  }
}

export async function readDigestContext(documentId: string, current: () => boolean): Promise<ContextRead> {
  if (!current()) return UNREAD;
  try {
    const frame = await readFrame(documentId, undefined, false);
    if (frame.kind !== "ready") return UNREAD;
    const { assignmentId, receipt } = frame.facts;
    if (!current()) return { range: null, receipt };
    const assignment = await readAssignmentVersion(assignmentId);
    const range = assignment.kind === "ready" ? { wordMin: assignment.value.wordMin ?? null, wordMax: assignment.value.wordMax ?? null } : null;
    return { range, receipt };
  } catch {
    return UNREAD;
  }
}

export function workDigestPort(current: () => boolean): WorkDigestPort {
  return {
    document: (documentId) => readDigestDocument(documentId, current),
    context: (documentId) => readDigestContext(documentId, current),
  };
}
