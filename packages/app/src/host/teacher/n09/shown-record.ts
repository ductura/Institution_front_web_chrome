/**
 * The record as the replay shows it (decision of 22 December 2026): a step that only writes the identifier of a paragraph is
 * shown together with the change before it, and so are the steps that write the sources in another order. Presentation only:
 * the record, its player and its steps stay as they are, and nothing is left out, since the paper after a shown change is the
 * paper after the steps shown with it.
 *
 * Everything in the replay counts the shown changes, so its numbers agree everywhere. What leaves the page or comes into it (a
 * link, the saved place) is always the record's own step, which `stepOf` and `shownOf` translate.
 */
import type { ReplaySession } from "@/client/replay";
import type { FootnoteText } from "@/client/replay-record/replay-footnotes";
import type { ParagraphHistoryEntry, ReplayPlayer, ReplayPlayerChange } from "@/client/replay-record/replay-player";

import { blockStep } from "./block-step";
import { combinedEvidence, type LevelledChange } from "./evidence";

type Player = Extract<ReplayPlayer, { ok: true }>;

export type ShownRecord = {
  player: Player;
  /** The shown change that holds the record's step; 0, the start, is itself. */
  shownOf: (step: number) => number;
  /** The record's step a shown change begins with: the one a link names. */
  stepOf: (shown: number) => number;
};

/** Whether what is said about the step is said about the change before it as well; what a mark of its own names stays apart. */
const saysNoMore = (step: ReplayPlayerChange, lead: ReplayPlayerChange): boolean =>
  step.restore === undefined && step.resolution === undefined && step.stepsNotReceived === undefined && step.pasteExternal === undefined
  && step.arrival?.late === lead.arrival?.late && step.arrival?.received === lead.arrival?.received
  && step.arrival?.recorded === lead.arrival?.recorded
  && (step.studio === undefined || lead.studio !== undefined)
  && (step.suggestion === undefined || (step.suggestion.beforeRevision === lead.suggestion?.beforeRevision && step.suggestion.authorRole === lead.suggestion.authorRole));

const together = (a: FootnoteText | undefined, b: FootnoteText): FootnoteText =>
  ({ removed: (a?.removed ?? "") + b.removed, inserted: (a?.inserted ?? "") + b.inserted });

/** The steps shown with the change before them. Every doubt keeps a step on its own. */
function joinedSteps(record: Player, changes: readonly ReplayPlayerChange[], sessions: readonly ReplaySession[]): Set<number> {
  const joined = new Set<number>();
  if (!changes.some((c) => c.kind === "structure")) return joined;
  const sessionOf = (segment: number) => sessions.find((s) => segment >= s.firstIndex && segment <= s.lastIndex)?.number ?? null;
  const gapBefore = new Set(record.entries.flatMap((e) => (e.entry === "gap" ? [e.beforeIndex] : [])));
  // Only a step that gives an empty paragraph its first identifier is worth reading two documents for. One the record reads as
  // text put into a paragraph or taken out of it is a change of the text, whatever its documents say.
  const named = new Set<number>();
  const withText = new Set<number>();
  for (const id of new Set(changes.flatMap((c) => c.blockIds))) {
    for (const e of record.paragraphHistory(id)) {
      if (e.entry !== "change") continue;
      if ((e.before ?? "") !== (e.after ?? "")) withText.add(e.index);
      else if (e.before === null) named.add(e.index);
    }
  }
  let last: { index: number; document: unknown } | null = null;
  let lead = changes[0]!;
  for (const c of changes) {
    // One event writes the sources in another order in several steps: one change, shown from its first step to its last.
    if (c.sourceOrder === "continuation" && c.index > 1) { joined.add(c.index); continue; }
    const before = changes[c.index - 2];
    if (c.kind === "structure" && before !== undefined && named.has(c.index) && !withText.has(c.index) && !gapBefore.has(c.index)
      && sessionOf(before.segment) === sessionOf(c.segment) && saysNoMore(c, lead)) {
      // With no gap between them, the document before a step is the one after the step before it.
      const was = last?.index === c.index - 1 ? last.document : record.documentBefore(c.index);
      const document = record.documentAt(c.index);
      last = { index: c.index, document };
      if (blockStep(was, document) === "identifier") { joined.add(c.index); continue; }
    }
    lead = c;
  }
  return joined;
}

export function shownRecord(record: Player, sessions: readonly ReplaySession[]): ShownRecord {
  const changes = record.entries.flatMap((e) => (e.entry === "change" ? [e.change] : []));
  const joined = joinedSteps(record, changes, sessions);
  if (joined.size === 0) return { player: record, shownOf: (step) => step, stepOf: (shown) => shown };

  /** By the record's step, its shown change; by the shown change, the first and the last step it holds. */
  const shown: number[] = [0];
  const first: number[] = [0];
  const last: number[] = [0];
  const shownChanges: (ReplayPlayerChange & LevelledChange)[] = [];
  for (const c of changes) {
    if (joined.has(c.index)) {
      const lead = shownChanges[shownChanges.length - 1]!;
      const combined = { ...lead, blockIds: [...new Set([...lead.blockIds, ...c.blockIds])] };
      if (c.sourceChanges) {
        const { removed = [], added = [] } = combined.sourceChanges ?? {};
        combined.sourceChanges = { removed: [...removed, ...c.sourceChanges.removed], added: [...added, ...c.sourceChanges.added] };
      }
      // The label describes all steps shown together, including those that only assign an identifier.
      const evidence = combinedEvidence([combined, c]);
      if (typeof evidence === "object") {
        delete combined.evidenceKind;
        combined.mixedEvidence = evidence;
      }
      shownChanges[shownChanges.length - 1] = combined;
      last[last.length - 1] = c.index;
    } else {
      shownChanges.push({ ...c, index: shownChanges.length + 1 });
      first.push(c.index);
      last.push(c.index);
    }
    shown[c.index] = shownChanges.length;
  }
  const total = shownChanges.length;
  // A gap past the last step stays past the last change.
  const shownOf = (step: number): number => shown[step] ?? step - record.total + total;
  const histories = new Map<string, readonly ParagraphHistoryEntry[]>();
  const historyOf = (blockId: string): readonly ParagraphHistoryEntry[] => {
    const out: ParagraphHistoryEntry[] = [];
    for (const e of record.paragraphHistory(blockId)) {
      const previous = out[out.length - 1];
      if (e.entry === "gap") out.push({ ...e, beforeIndex: shownOf(e.beforeIndex) });
      // The joined step moved no text of the paragraph: its last wording is its own, and the footnotes a named paragraph came with.
      else if (previous?.entry === "change" && previous.index === shownOf(e.index)) out[out.length - 1] = { ...previous, after: e.after, ...(e.footnotes && { footnotes: together(previous.footnotes, e.footnotes) }), ...(e.cells && { cells: [...(previous.cells ?? []), ...e.cells] }) };
      else out.push({ ...e, index: shownOf(e.index) });
    }
    return out;
  };
  return {
    shownOf,
    stepOf: (at) => first[at] ?? at,
    player: {
      ...record,
      total,
      entries: record.entries.flatMap((e): Player["entries"] =>
        e.entry === "gap" ? [{ ...e, beforeIndex: shownOf(e.beforeIndex) }]
          : joined.has(e.change.index) ? [] : [{ entry: "change", change: shownChanges[shownOf(e.change.index) - 1]! }]),
      documentAt: (index) => record.documentAt(last[index] ?? Number.NaN),
      documentBefore: (index) => record.documentBefore(first[index] ?? Number.NaN),
      paragraphHistory: (blockId) => {
        let history = histories.get(blockId);
        if (history === undefined) histories.set(blockId, (history = historyOf(blockId)));
        return history;
      },
    },
  };
}
