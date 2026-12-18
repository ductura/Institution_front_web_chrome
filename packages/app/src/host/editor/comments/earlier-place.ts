// V11-PREMJESTENO-WEB: where a comment whose text is gone stood in the submitted version it was
// written on (the thread's own revision). The server decides what may be read, the client never
// picks a version:
// - work.version.get serves the active mentor the submission and the versions sent for revision
//   (SRV server/http/time-machine), any submitted revision, not only the live one;
// - otherwise the course teacher's route (readSubmittedVersion) serves the live submission only.
// A 404 from both means no submitted version is readable for this comment (another revision, a
// withdrawn submission, no relation). The place is found by block id and quote, never guessed.
import { readTimeMachineVersion } from "@/client/time-machine";
import { blockText, commentBlocks, placeAnchor, type LiveTextDocument } from "@/components/teacher/comment-place";
import type { TextAnchor } from "@/domain/collaboration";
import { validateDocumentV4, validateDocumentV5, validateVersionedDocument } from "@/domain/document";
import { readSubmittedVersion } from "../../teacher/pre-submit/read";

export type EarlierPlace =
  | { readonly kind: "found"; readonly revision: number; readonly before: string; readonly quote: string; readonly after: string }
  | { readonly kind: "notInVersion" | "noVersion" | "signedOut" | "unavailable" };

export type EarlierReads = { readonly mentor: typeof readTimeMachineVersion; readonly teacher: typeof readSubmittedVersion };
const READS: EarlierReads = { mentor: readTimeMachineVersion, teacher: readSubmittedVersion };

function parse(text: string): LiveTextDocument | null {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return null; }
  const v5 = validateDocumentV5(raw);
  if (v5.ok) return v5.doc;
  const v4 = validateDocumentV4(raw);
  if (v4.ok) return v4.doc;
  const older = validateVersionedDocument(raw);
  return older.ok && older.doc.schemaVersion !== 2 ? older.doc as LiveTextDocument : null;
}

async function readDocument(documentId: string, revision: number, reads: EarlierReads) {
  const mentor = await reads.mentor(documentId, revision);
  if (mentor.kind === "ready") return parse(mentor.document) ?? "unavailable" as const;
  if (mentor.kind !== "notFound") return mentor.kind;
  const teacher = await reads.teacher(documentId, revision);
  if (teacher.kind === "document") return teacher.document.schemaVersion === 2 ? null : teacher.document as LiveTextDocument;
  return teacher.kind === "signedOut" || teacher.kind === "unavailable" ? teacher.kind : "noVersion" as const;
}

export async function readEarlierPlace(
  documentId: string, anchor: TextAnchor, revision: number | null, reads: EarlierReads = READS,
  pending?: Map<number, ReturnType<typeof readDocument>>,
): Promise<EarlierPlace> {
  if (revision === null) return { kind: "noVersion" };
  try {
    // The provider owns this map for one document. Release the document as soon as the read settles.
    let request = pending?.get(revision);
    if (!request) {
      request = readDocument(documentId, revision, reads).finally(() => pending?.delete(revision));
      pending?.set(revision, request);
    }
    const doc = await request;
    if (typeof doc === "string") return { kind: doc };
    const range = doc && placeAnchor(doc, anchor);
    const node = doc && range && commentBlocks(doc).find((block) => block.id === range.nodeId);
    if (!range || !node) return { kind: "notInVersion" };
    const text = blockText(node);
    return { kind: "found", revision, before: text.slice(0, range.start), quote: text.slice(range.start, range.end), after: text.slice(range.end) };
  } catch {
    return { kind: "unavailable" };
  }
}
