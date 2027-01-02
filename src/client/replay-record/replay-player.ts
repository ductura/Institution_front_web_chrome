import type { ReplayCitationChange } from "./replay-citations";
import type { FootnoteText } from "./replay-footnotes";
import type { ReplayCellChange } from "./replay-tables";
import type { ParagraphRestoreMark } from "../paragraph-restores";
import type { ArrivalMark, Interruption, RestoreMark, StepsNotReceivedMark, SuggestionMark } from "../replay-marks";
import type { EvidenceChainHeadV2 } from "@/domain/forensics/evidence-chain-v2";
import type { EvidencePasteExternalV4, EvidenceSegmentV2, EvidenceSourceV2 } from "@/domain/forensics/evidence-segment-v2";
import type { JcsJsonValue } from "@/domain/forensics/jcs";

import {
  buildReplayTimeline,
  type ReplayAnnotation,
  type ReplayChangeKind,
  type ReplaySourceChanges,
  type ReplayEvidenceKind,
  type ReplayResolution,
  type ReplayStepReplayer,
  type ReplayTimelineRefusal,
  type ReplayPace,
  type ReplayTimeline,
  revisionZeroHashOf,
} from "./replay-timeline";

/**
 * The one replay player of a work (DAN-537, rb 261, contract on #1836): the
 * student and the teacher see the same changes, the same gaps and the same
 * paragraph history from the same record, and nothing here takes who looks
 * as an input (PRODUCT §5 rule 5).
 *
 * Only a segment with an arrival carries both minutes. No pause or
 * distance between segments reaches its output: the timeline is built with
 * no session break at all, so the time between segments is never compared
 * (D-143, D-239; tempo is rb 262). A change is only "change n of N".
 *
 * Every gap in the record is an entry of its own at its place, never filled
 * in and never left out: the record starts later than the work, the record
 * breaks and resumes from a verified document, or the record breaks with no
 * document to resume from and the rest is not replayed. Paragraph history
 * carries every gap of the record at its place too, since a paragraph may
 * have changed inside any of them. A record that fails any check gives no
 * player at all, never a partial one.
 */

export type ReplayGap =
  /** The record begins after the work began: history before it is not here. */
  | "starts_later"
  /** A break in the record; the replay resumes from a verified document. */
  | "resumed"
  /** A break with no document to resume from: what follows is not replayed. */
  | "not_resumed";

/** A change in chain order. */
export type ReplayPlayerChange = ReplayAnnotation & {
  /** 1 to N, in chain order. */
  index: number;
  /** Recorded event of the first step. Steps may share it and it can restart after a gap. */
  sequence?: number;
  kind: ReplayChangeKind;
  source: EvidenceSourceV2;
  /** PASTE-IZVOR: as the timeline's change. */
  pasteExternal?: EvidencePasteExternalV4;
  /** Verified source membership changes only. A removed id can enter again at a later index. */
  sourceChanges?: ReplaySourceChanges;
  /** As the timeline's change: steps that only write the sources in another order are one change to a reader. */
  sourceOrder?: "start" | "continuation";
  /** Only verified differences in citation counts, grouped by paragraph and citation attributes. */
  citationChanges?: readonly ReplayCitationChange[];
  /** R-61: as the timeline's change. */
  evidenceKind?: ReplayEvidenceKind;
  blockIds: readonly string[];
  /** The index of the segment of the record that holds this change (REPRO-SESIJE-WEB: where a session begins). */
  segment: number;
  /**
   * KR-V4-RESOLUTION: only on the first change of a segment committed over a
   * conflict (the device kept its text, begun from revision
   * `conflictBaseRevision`). The same for every viewer; the revisions of the
   * other device stay before it in the record.
   */
  resolution?: { conflictBaseRevision: number };
  /** OPORAVAK-SLANJA: only on the first change of a segment whose client said that steps before it were not received. */
  stepsNotReceived?: true;
  /** R-143: what the browser said interrupted the recording; absent means the cause is unknown. */
  interruption?: Interruption;
};

export type ReplayPlayerEntry =
  | { entry: "change"; change: ReplayPlayerChange }
  /** Before change `beforeIndex`; N + 1 when it ends a stopped record. */
  | { entry: "gap"; gap: ReplayGap; beforeIndex: number };

export type ParagraphHistoryEntry =
  | (ReplayAnnotation & {
      entry: "change";
      index: number;
      kind: ReplayChangeKind;
      source: EvidenceSourceV2;
      before: string | null;
      after: string | null;
      removed: string;
      inserted: string;
      /** The text of the paragraph's footnotes the change took out and put in; never part of the texts above (`editText`). */
      footnotes?: FootnoteText;
      /** The cells whose text the change touched, when the block is a table; read by `editText` like the footnotes. */
      cells?: readonly ReplayCellChange[];
    })
  | { entry: "gap"; gap: ReplayGap; beforeIndex: number };

export type ReplayPlayer =
  | {
      ok: true;
      /** Step format from the verified first segment, absent for an empty record. */
      transactionFormat?: string;
      /** N: the number of changes replayed. */
      total: number;
      /** Changes and gaps in record order. */
      entries: readonly ReplayPlayerEntry[];
      /** `stopped` when a break had no document to resume from. */
      end: "complete" | "stopped";
      /** The editor's JSON of the document after change `index`; 0 is the start. */
      documentAt(index: number): JcsJsonValue;
      /** The verified document before change 1..N, including its resume checkpoint after a gap. */
      documentBefore(index: number): JcsJsonValue;
      /** The changes that touched one paragraph, in order, with every gap of the record at its place. */
      paragraphHistory(blockId: string): readonly ParagraphHistoryEntry[];
    }
  | ReplayTimelineRefusal;

/** The whole record as the replay pages gave it; no time, no reader. */
export type ReplayRecord = {
  restores?: Readonly<Record<string, RestoreMark>>;
  paragraphRestores?: Readonly<Record<string, ParagraphRestoreMark>>;
  suggestions?: Readonly<Record<string, SuggestionMark>>;
  arrivals?: Readonly<Record<string, ArrivalMark>>;
  startDocument: string | null;
  segments: readonly string[];
  head: EvidenceChainHeadV2 | null;
  resumeDocuments: Readonly<Record<string, string>>;
  /** KR-V4-RESOLUTION: the pages' marks per segment hash; none from an older server. */
  resolutions?: Readonly<Record<string, ReplayResolution>>;
  stepsNotReceived?: Readonly<Record<string, StepsNotReceivedMark>>;
};

type Gap = { gap: ReplayGap; beforeIndex: number };

/** Places each gap before the entry of its index; a gap past the last change goes last. */
function interleave<T>(items: readonly { index: number; item: T }[], gaps: readonly Gap[]): (T | ({ entry: "gap" } & Gap))[] {
  const out: (T | ({ entry: "gap" } & Gap))[] = [];
  let next = 0;
  for (const { index, item } of items) {
    let gap = gaps[next];
    while (gap !== undefined && gap.beforeIndex <= index) {
      out.push({ entry: "gap", ...gap });
      gap = gaps[++next];
    }
    out.push(item);
  }
  for (const gap of gaps.slice(next)) out.push({ entry: "gap", ...gap });
  return out;
}

export async function buildReplayPlayer<TDocument>(
  record: ReplayRecord,
  replayer: ReplayStepReplayer<TDocument>,
  pace: ReplayPace = {},
): Promise<ReplayPlayer> {
  const timeline = await buildReplayTimeline(
    // No session break: the time between segments is never compared (D-239).
    { ...record, sessionBreakAboveMinutes: Number.POSITIVE_INFINITY },
    replayer,
    pace,
  );
  return timeline.ok ? playerOf(record, timeline) : timeline;
}

/** The player over the verified timeline of `record`, wherever the timeline was built. */
export function playerOf(record: ReplayRecord, timeline: Extract<ReplayTimeline, { ok: true }>): Extract<ReplayPlayer, { ok: true }> {
  // The timeline puts the "starts later" gap first, before any break; it is
  // recognised here from the verified first segment, not from its index.
  let startsLater = false;
  let transactionFormat: string | undefined;
  const firstSegment = record.segments[0];
  if (firstSegment !== undefined) {
    const first = JSON.parse(firstSegment) as EvidenceSegmentV2;
    transactionFormat = first.captureContext.transactionFormat;
    startsLater =
      first.sequenceFrom !== 1 ||
      first.initialDocumentHash !== revisionZeroHashOf(transactionFormat);
  }
  const gaps: Gap[] = [];
  for (const marker of timeline.markers) {
    if (marker.kind !== "gap") continue;
    const gap: ReplayGap = startsLater && gaps.length === 0 ? "starts_later" : marker.resumed ? "resumed" : "not_resumed";
    gaps.push({ gap, beforeIndex: marker.beforeIndex });
  }

  // KR-V4-RESOLUTION: a mark before a change past the last one (a segment with no step) names no change.
  const resolvedAt = new Map<number, number>();
  const notReceivedBefore = new Map<number, Interruption | undefined>();
  for (const marker of timeline.markers) {
    if (marker.kind === "resolution") resolvedAt.set(marker.beforeIndex, marker.conflictBaseRevision);
    if (marker.kind === "stepsNotReceived") notReceivedBefore.set(marker.beforeIndex, marker.interruption);
  }
  const changes: ReplayPlayerChange[] = timeline.changes.map(({ index, sequence, kind, source, sourceChanges, sourceOrder, citationChanges, pasteExternal, evidenceKind, blockIds, segment, studio, aiTransferId, restore, suggestion, arrival }) => {
    const conflictBaseRevision = resolvedAt.get(index);
    return {
      index,
      sequence,
      kind,
      source,
      ...(citationChanges && { citationChanges }),
      ...(pasteExternal && { pasteExternal }),
      ...(sourceChanges && { sourceChanges }),
      ...(sourceOrder && { sourceOrder }),
      ...(evidenceKind && { evidenceKind }),
      blockIds: [...blockIds],
      segment,
      ...(studio && { studio }),
      ...(aiTransferId && { aiTransferId }),
      ...(restore && { restore }),
      ...(suggestion && { suggestion }),
      ...(arrival && { arrival }),
      ...(conflictBaseRevision === undefined ? {} : { resolution: { conflictBaseRevision } }),
      ...(notReceivedBefore.has(index) && { stepsNotReceived: true as const }),
      ...(notReceivedBefore.get(index) && { interruption: notReceivedBefore.get(index) }),
    };
  });
  const entries = interleave<ReplayPlayerEntry>(
    changes.map((change) => ({ index: change.index, item: { entry: "change", change } })),
    gaps,
  ) as ReplayPlayerEntry[];

  const kindAt = new Map(changes.map((change) => [change.index, change]));
  // ARH-R1: a paragraph's history is read once; every later read (each playback tick) gets the same entries.
  const histories = new Map<string, readonly ParagraphHistoryEntry[]>();
  const historyOf = (blockId: string): readonly ParagraphHistoryEntry[] =>
    interleave<ParagraphHistoryEntry>(
      timeline.blockHistory(blockId).map(({ index, before, after, removed, inserted }) => {
        const change = kindAt.get(index) as ReplayPlayerChange;
        const atoms = timeline.changes[index - 1]?.footnoteChanges?.find((row) => row.blockId === blockId);
        return {
          index,
          item: {
            entry: "change", index, kind: change.kind, source: change.source, before, after, removed, inserted,
            ...(atoms && (atoms.removed !== "" || atoms.inserted !== "") && { footnotes: { removed: atoms.removed, inserted: atoms.inserted } }),
            ...(atoms?.cells && { cells: atoms.cells }),
            ...(change.studio && { studio: change.studio }),
            ...(change.restore && { restore: change.restore }),
            ...(change.suggestion && { suggestion: change.suggestion }),
          },
        };
      }),
      gaps,
    ) as ParagraphHistoryEntry[];
  const player: Extract<ReplayPlayer, { ok: true }> = {
    ok: true,
    ...(transactionFormat && { transactionFormat }),
    total: changes.length,
    entries,
    end: timeline.end,
    documentAt: (index) => timeline.documentAt(index),
    documentBefore: (index) => timeline.documentBefore(index),
    paragraphHistory: (blockId) => {
      let history = histories.get(blockId);
      if (history === undefined) histories.set(blockId, (history = historyOf(blockId)));
      return history;
    },
  };
  originals.set(player, timeline);
  return player;
}

/** All positions are one-based. The segment hash binds the document, event and chain prefix,
 * even when a gap restarts event numbering. This identifies a step, never a submission attempt. */
export type ReplayStepReference = {
  readonly segmentHash: string;
  readonly sequence: number;
  readonly step: number;
};

export type ReplayStepReferences = {
  /** Raw record step, before presentation joins identifier assignments. */
  at(index: number): ReplayStepReference | null;
  /** Exact raw step, never a neighbour or an unplayed step beyond a break. */
  indexOf(reference: ReplayStepReference): number | null;
};

type Original = Extract<ReplayPlayer, { ok: true }>;
// A shown player may copy the original's fields while renumbering its steps. Only the original
// has these coordinates. Keep the lookup lazy: most readers never request the index.
const originals = new WeakMap<Original, Extract<ReplayTimeline, { ok: true }>>();

/** Call on the original player. Translate shown positions with stepOf before lookup and shownOf
 * after resolving a reference. A gap and the initial document have no reference. */
export function replayStepReferences(player: ReplayPlayer): ReplayStepReferences | null {
  const timeline = player.ok && originals.get(player);
  if (!timeline) return null;
  // buildReplayTimeline checks one change per recorded step. Event sequences are consecutive
  // inside a segment but can restart after a break, so count within each (segment, sequence).
  const steps: ReplayStepReference[] = [];
  const first = new Map<string, number>();
  for (const { segment, sequence, index } of timeline.changes) {
    const segmentHash = timeline.segmentHashes[segment];
    if (!segmentHash || !Number.isSafeInteger(sequence) || sequence < 1) return null;
    const key = segmentHash + "/" + sequence;
    const previous = steps.at(-1);
    const same = previous?.segmentHash === segmentHash && previous.sequence === sequence;
    if (!same) {
      if (first.has(key)) return null;
      first.set(key, index);
    }
    steps.push({ segmentHash, sequence, step: same ? previous.step + 1 : 1 });
  }
  return {
    at(index) {
      const ref = steps[index - 1];
      return ref ? { ...ref } : null;
    },
    indexOf({ segmentHash, sequence, step }) {
      const start = first.get(segmentHash + "/" + sequence);
      if (start === undefined || !Number.isSafeInteger(step) || step < 1) return null;
      const index = start + step - 1;
      const ref = steps[index - 1];
      return ref?.segmentHash === segmentHash && ref.sequence === sequence && ref.step === step ? index : null;
    },
  };
}
