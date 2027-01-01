import type { ReplayPlayerChange, ReplayPlayerEntry } from "@/client/replay-record/replay-player";
import { evidenceOf, type Evidence } from "../evidence";
import { EVIDENCE_SOURCES_V2, type EvidenceSourceV4 } from "@/domain/forensics/evidence-segment-v2";
import { addedCitations } from "../captioned";
import type { SubmissionEvent, Submissions } from "../submissions";

// A submission may share an index with a change, but never its source.
type Moment =
  | { kind: "text" | "import" | "suggestion" | "citation" | "edit"; index: number; evidence: Evidence }
  | { kind: "first" | "submission" | "return"; index: number; evidence?: never };

// V4 extends the older source union still declared by ReplayPlayerChange.
const imported = (source: EvidenceSourceV4) => source === "import";

// D-343: treat all ways of entering text alike. Use the closed v2 vocabulary, excluding transfers,
// automatic replacements and changes of unknown origin. Later formats add other operations.
const ordinaryInput = new Set<EvidenceSourceV4>(EVIDENCE_SOURCES_V2.filter(source =>
  source !== "paste" && source !== "cut" && source !== "drop"
  && source !== "system-replacement" && source !== "unattributed"));

type Edits = ReadonlyMap<number, { inserted: string; removed?: string; footnotes?: unknown }>;
type ParagraphPair = (index: number, a: string, b: string) => boolean;

/** One edit that puts in or takes out at least this many characters is a larger edit. */
export const MAJOR_EDIT_CHARACTERS = 200;

// The fixed order of the list: by what a moment is, never by a judgement about the work.
const KIND_ORDER: readonly Moment["kind"][] = ["submission", "first", "edit", "citation", "import", "suggestion", "text", "return"];
const rank = (moment: Moment) => KIND_ORDER.indexOf(moment.kind);

/** The moments in the fixed order of their kinds. `milestones` itself gives them in the order of the record. */
export const byKind = <T extends Moment>(moments: readonly T[]): T[] => [...moments].sort((a, b) => rank(a) - rank(b));

/** The single largest edit at or above the threshold; equal sizes keep the earlier one. */
function majorEdit(entries: readonly ReplayPlayerEntry[], texts: Edits): Moment | null {
  let found: Moment | null = null;
  let largest = MAJOR_EDIT_CHARACTERS - 1;
  for (const entry of entries) {
    if (entry.entry === "gap") continue;
    const { index, source, studio, restore, stepsNotReceived } = entry.change;
    // An import has its own moment. A restored version, an automatic replacement or a group of steps is not one edit.
    if (imported(source) || studio || restore || stepsNotReceived || source === "system-replacement") continue;
    const { inserted = "", removed = "" } = texts.get(index) ?? {};
    // The same text taken out and put back is a move.
    if (inserted === removed) continue;
    const size = Math.max([...inserted].length, [...removed].length);
    if (size > largest) {
      largest = size;
      found = { kind: "edit", index, evidence: evidenceOf(entry.change) };
    }
  }
  return found;
}

/** One derived moment, never a claim about a person's attention. Collapse consecutive edits of the same block.
 * Only the first A-B-A candidate warrants a snapshot read, even in a long record full of table edits. */
function returnToParagraph(entries: readonly ReplayPlayerEntry[], texts: Edits, paragraphs: ParagraphPair): number | null {
  let earlier: string | undefined;
  let last: string | undefined;
  let previous: ReplayPlayerChange | undefined;
  for (const entry of entries) {
    if (entry.entry === "gap") {
      earlier = last = undefined;
      previous = undefined;
      continue;
    }
    const change = entry.change;
    const { blockIds, index, kind, segment, sequence } = change;
    const text = texts.get(index);
    const id = blockIds.length === 1 ? blockIds[0] : undefined;
    const continuation = previous?.segment === segment && previous.sequence === sequence;
    previous = change;
    // A single event can touch several blocks. Do not treat its steps as visits to different paragraphs.
    if (!id || sequence === undefined || (continuation && id !== last)
      || change.stepsNotReceived || change.resolution || change.restore || change.suggestion || change.studio
      || !ordinaryInput.has(change.source)
      || (kind !== "insert" && kind !== "replace" && kind !== "delete")
      || text?.footnotes || (!text?.inserted.trim() && !text?.removed?.trim())) {
      earlier = last = undefined;
      continue;
    }
    if (id === last) continue;
    if (id === earlier && last) return paragraphs(index, id, last) ? index : null;
    earlier = last;
    last = id;
  }
  return null;
}

export function milestones(
  entries: readonly ReplayPlayerEntry[], texts: Edits,
  sent: Submissions, submissions: readonly SubmissionEvent[], emptyStart: boolean, paragraphs?: ParagraphPair,
  sources: Parameters<typeof addedCitations>[0] = [],
): Moment[] {
  const events: Moment[] = [];
  let firstPossible = emptyStart, sawImport = false, sawSuggestion = false;
  // A citation is called the first one only while the record up to it is whole.
  const cited = Math.min(...addedCitations(sources).keys());
  let whole = emptyStart;
  for (const entry of entries) {
    if (entry.entry === "gap") { firstPossible = whole = false; continue; }
    const { index, source, studio, suggestion } = entry.change;
    const evidence = evidenceOf(entry.change);
    // Earlier text may be missing, but the reported change itself is still known.
    if (entry.change.stepsNotReceived) firstPossible = whole = false;
    if (whole && index === cited) {
      events.push({ kind: "citation", index, evidence });
      whole = false;
    }
    if (firstPossible && texts.get(index)?.inserted.trim()) {
      events.push({ kind: "text", index, evidence });
      firstPossible = false;
    }
    if (!sawImport && imported(source) && !studio) {
      events.push({ kind: "import", index, evidence });
      sawImport = true;
    }
    if (!sawSuggestion && suggestion?.authorRole === "teacher") {
      events.push({ kind: "suggestion", index, evidence });
      sawSuggestion = true;
    }
  }
  // Before the submissions: one at the same position comes after the edit of the work.
  const edit = majorEdit(entries, texts);
  if (edit) events.push(edit);
  // With no history, the single pinned marker names a revision, not an attempt.
  // Even the last observed submission may still be returned for another round.
  const first = submissions.find((e) => e.kind === "submission" && e.attempt === 1);
  const knownFirst = first && !submissions.some((e) => e.kind === "withdrawal" && e.submissionId === first.submissionId);
  let latest = 0;
  for (const [index, attempt] of sent) {
    if (knownFirst && attempt === 1) events.push({ kind: "first", index });
    else latest = Math.max(latest, index);
  }
  if (latest) events.push({ kind: "submission", index: latest });
  // Five at most: the last kinds of the fixed order give way.
  for (const dropped of byKind(events).slice(5)) events.splice(events.indexOf(dropped), 1);
  if (paragraphs && events.length < 5) {
    const index = returnToParagraph(entries, texts, paragraphs);
    // A submission at the same position comes after the edit of the work.
    if (index !== null) events.unshift({ kind: "return", index });
  }
  return events.sort((a, b) => a.index - b.index);
}
