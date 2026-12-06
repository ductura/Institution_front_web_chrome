// V11-PREMJESTENO-WEB: where a comment whose text is gone stood in the submitted version it was
// written on. Read only through the teacher route (readSubmittedVersion) with the thread's own
// revision: the server gives a submitted version only to whoever may see the work and answers 404
// for anything else (another revision, a withdrawn submission), so nothing here picks a version or
// decides who may look. The place is found by the anchor's block id and quote (placeAnchor), never guessed.
import { blockText, commentBlocks, placeAnchor, type LiveTextDocument } from "@/components/teacher/comment-place";
import type { TextAnchor } from "@/domain/collaboration";
import { readSubmittedVersion } from "../../teacher/pre-submit/read";

export type EarlierPlace =
  | { readonly kind: "found"; readonly revision: number; readonly before: string; readonly quote: string; readonly after: string }
  | { readonly kind: "notInVersion" | "noVersion" | "signedOut" | "unavailable" };

type Read = typeof readSubmittedVersion;

export async function readEarlierPlace(
  documentId: string, anchor: TextAnchor, revision: number | null, read: Read = readSubmittedVersion,
): Promise<EarlierPlace> {
  if (revision === null) return { kind: "noVersion" };
  const answer = await read(documentId, revision);
  if (answer.kind === "signedOut" || answer.kind === "unavailable") return { kind: answer.kind };
  if (answer.kind !== "document") return { kind: "noVersion" };
  if (answer.document.schemaVersion === 2) return { kind: "notInVersion" };
  const doc = answer.document as LiveTextDocument;
  const range = placeAnchor(doc, anchor);
  const node = range && commentBlocks(doc).find((block) => block.id === range.nodeId);
  if (!range || !node) return { kind: "notInVersion" };
  const text = blockText(node);
  return { kind: "found", revision, before: text.slice(0, range.start), quote: text.slice(range.start, range.end), after: text.slice(range.end) };
}
