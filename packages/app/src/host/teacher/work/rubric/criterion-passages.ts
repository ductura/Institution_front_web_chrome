// OC-50: the passages of a work the teacher linked to a criterion. They are the teacher's own, private like the marks, and they
// say where to look: no number, order or level comes from them.
import type { Facts } from "../../n06/model";
import type { ShownSubmission } from "../shown-submission";
import type { TextBlock } from "../../../shared/provenance/marked-text";
import { settleWrite } from "../../../shared/actions/write-outcome";
import type { Call } from "./port";

export const PASSAGES_MAX = 20;
/** The linked paragraph ids of each criterion. */
export type Links = ReadonlyMap<string, readonly string[]>;
export type LinksRead = { kind: "ready"; rubricVersion: number; links: Links } | { kind: "unavailable" | "signedOut" };
export type LinksSave = { kind: "saved"; passages: readonly string[] } | { kind: "changed"; links: Links } | { kind: "otherVersion"; read: LinksRead } | { kind: "signedOut" | "gone" | "conflict" | "failed" | "unconfirmed" };

export async function readLinks(call: Call, documentId: string): Promise<LinksRead> {
  try {
    const read = await call("teacher.work-rubric-aids.get", { params: { documentId }, query: undefined, body: undefined });
    if (!read.ok) return { kind: read.status === 401 ? "signedOut" : "unavailable" };
    return { kind: "ready", rubricVersion: read.body.rubricVersion, links: new Map(read.body.criteria.map((c) => [c.criterionId, c.passages])) };
  } catch {
    return { kind: "unavailable" };
  }
}

const same = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((id) => b.includes(id));

/** The write replaces the whole list, so it goes out only while the server still holds the list the teacher started from. */
export async function saveLinks(call: Call, documentId: string, criterionId: string, rubricVersion: number, expectedSubmissionId: string | null, from: readonly string[], passages: readonly string[]): Promise<LinksSave> {
  const now = await readLinks(call, documentId);
  if (now.kind !== "ready") return { kind: now.kind === "signedOut" ? "signedOut" : "failed" };
  // The latest rubric can reuse both the criterion id and its exact selection.
  if (now.rubricVersion !== rubricVersion) return { kind: "otherVersion", read: now };
  const held = now.links.get(criterionId);
  if (held === undefined) return { kind: "gone" };
  if (same(held, passages)) return { kind: "saved", passages: held };
  if (!same(held, from)) return { kind: "changed", links: now.links };
  const sent = await settleWrite(() => call("teacher.work-rubric-passages-for-version.put", { params: { documentId, criterionId }, query: undefined, body: { passages: [...passages], expectedSubmissionId, expectedRubricVersion: rubricVersion } }),
    { expected: (r) => r.body.criterionId === criterionId && same(r.body.passages, passages) });
  if (sent.kind === "done") return { kind: "saved", passages: sent.result.body.passages };
  if (sent.kind === "unconfirmed") return sent;
  if (sent.status === 409) return { kind: "conflict" };
  return { kind: sent.status === 401 ? "signedOut" : sent.status === 404 ? "gone" : "failed" };
}

export type Linked = { id: string; text: string | null; /** Its place in the work on screen, from 1; null when it is not there. */ ordinal: number | null };

/** The linked paragraphs in the order of the work; the ones no longer in it come last and keep their link to the replay. */
export function linkedOf(blocks: readonly TextBlock[], ids: readonly string[]): Linked[] {
  const at = new Map(blocks.map((block, i) => [block.id, i]));
  return ids.map((id): Linked => {
    const i = at.get(id);
    return i === undefined ? { id, text: null, ordinal: null } : { id, text: blocks[i]!.text, ordinal: i + 1 };
  }).sort((a, b) => (a.ordinal ?? Infinity) - (b.ordinal ?? Infinity));
}

// Reuse the header's verified receipt. Withheld records, stale headers and an uncertain
// submission must never turn a paragraph link into a link to the live record.
export function canReplayPassage(
  facts: Pick<Facts, "state" | "receipt" | "withheld"> | null | undefined,
  { target, revision }: Pick<ShownSubmission, "target" | "revision">,
): boolean {
  if (!facts || facts.withheld) return false;
  if (target.kind === "none") return facts.state === "nije_predano" && facts.receipt === null && revision === null;
  return target.kind === "ready" && (facts.state === "predano" || facts.state === "nakon_roka")
    && facts.receipt !== null && !!target.id && facts.receipt.submissionId === target.id && facts.receipt.version === revision
    && Number.isSafeInteger(revision) && revision > 0 && revision < 1e15;
}
