import type { ReplayCitationChange } from "./replay-citations";
import type { ReplayFootnoteChange } from "./replay-footnotes";
import { difference } from "./text-difference";
import { noPause, type MainThreadPause } from "../../../packages/editor-core/src/editor/main-thread-pause";
import { openDocuments, packDocuments, type DocumentParts, type PackedDocuments } from "./replay-packed";
import { isStudioInsertion } from "./studio-origin";
import { type ArrivalMark, type Interruption, replayMarks, replayResolutions, type ReplayResolution, type RestoreMark, type StepsNotReceivedMark, type SuggestionMark } from "../replay-marks";
export type { ReplayResolution } from "../replay-marks";
import type { ParagraphRestoreMark } from "../paragraph-restores";
import {
  EDIT_STEP_FORMAT_V1,
  EDIT_STEP_FORMAT_V3,
  EDIT_STEP_FORMAT_V4,
  EDIT_STEP_FORMAT_V5,
  parseEditSteps,
  type EditStepV1,
  type EditStepV3,
  type EditStepV4,
} from "@/domain/document/edit-step";
import { REVISION_ZERO_SHA256, REVISION_ZERO_V3_SHA256, REVISION_ZERO_V4_SHA256, REVISION_ZERO_V5_SHA256 } from "@/domain/document/revision-zero";
import { sourceMoveRun, type SourceMoveRun } from "@/domain/document/source-order";
import { sha256BytesWebCrypto, sha256WebCrypto } from "@/domain/forensics/crypto";
import {
  verifyEvidenceChainV2,
  type EvidenceChainHeadV2,
} from "@/domain/forensics/evidence-chain-v2";
import { EvidenceContentNotSupportedV2 } from "@/domain/forensics/evidence-replay-v2";
import type {
  EvidenceEventV2,
  EvidencePasteExternalV4,
  EvidenceSegmentV2,
  EvidenceSourceV2,
  EvidenceSourceV4,
  EvidenceStepFormat,
} from "@/domain/forensics/evidence-segment-v2";
import { canonicalizeJcs, type JcsJsonValue } from "@/domain/forensics/jcs";

/**
 * The replay timeline of one work (DAN-344, contract on #923 §4; D-143): one
 * change per recorded step, in chain order, and the document after each.
 * Pure apart from the injected step replayer; the same function for the
 * student and the teacher, with no input about who looks (PRODUCT §5 rule 5).
 *
 * Every byte, the chain to the head and every step are checked. The first
 * failure gives `{ ok: false }` and no timeline at all, never a partial or
 * repaired one. A break in the chain stops the replay there; it continues
 * only from a document whose hash is exactly the one the next segment starts
 * from (P2), and the break stays visible as a `gap` marker.
 *
 * Nothing here measures a person: no speed, duration, count per time, share
 * or score (D-143, PRODUCT §5 rules 2 and 4). A pause has no duration.
 */

/** Applies the steps of one event one by one; supplied by an adapter. */
export interface ReplayStepReplayer<TDocument> {
  readonly transactionFormat: string;
  /** Reads a canonical document; throws if it is not a valid one. */
  load(canonical: JcsJsonValue): TDocument;
  /** JSON form whose JCS string is hashed and compared. */
  toCanonical(document: TDocument): JcsJsonValue;
  /**
   * The UTF-8 bytes of exactly `canonicalizeJcs(toCanonical(document))`, with
   * the same refusals, but free to reuse the text of blocks that did not
   * change. The start, every resumed document, the end of every
   * WHOLE_DOCUMENT_EVERY_SEGMENTS segments and the end of the record never
   * rely on it.
   */
  canonicalBytes?(document: TDocument): Uint8Array<ArrayBuffer>;
  /**
   * Every step of the event applied exactly and in order: the document after
   * each step and the ids of the top-level blocks the step touched, before or
   * after it. Throws or rejects on any step it refuses.
   */
  steps(document: TDocument, event: EvidenceEventV2): AsyncIterable<{ document: TDocument; blockIds: readonly string[]; citationChanges?: readonly ReplayCitationChange[]; footnoteChanges?: readonly ReplayFootnoteChange[] }>;
  /** The ids of the sources of the work, in their order. */
  sourceIds?(document: TDocument): readonly string[];
  /**
   * The editor's JSON of any document the steps produce, for display only:
   * never hashed or compared. Inside an event a document need not be a
   * canonical one (a split block has no id until the event's next step, a
   * cleared document is empty until text is typed), so `toCanonical` would
   * refuse it.
   */
  toView(document: TDocument): JcsJsonValue;
  /** What a worker needs to hand the documents over as plain data. */
  parts: DocumentParts<TDocument>;
  /** Plain text of the top-level block with that id, or `null` when there is none. */
  blockText(document: TDocument, blockId: string): string | null;
}

/** Source ids entering or leaving the work at this verified step, never a start or resume snapshot. */
export type ReplaySourceChanges = {
  readonly added: readonly string[];
  readonly removed: readonly string[];
};

export type ReplayChangeKind = "insert" | "delete" | "replace" | "format" | "structure";

export type ReplayEvidenceKind = "observed" | "imported";

/**
 * The signed sources that are not an observed input (D-44, D-198): text from a file is imported, never observed.
 * `unattributed` is also how an ordinary import of a file is written, and `ai-transfer` is a kind of its own
 * (evidence-segment-v4), so neither says one of the two. Every other source is an observed input, one like another
 * (D-343); the test goes through all of them, so a new source has to be decided there.
 */
const NOT_OBSERVED: Readonly<Partial<Record<EvidenceSourceV4, ReplayEvidenceKind | null>>> = { import: "imported", unattributed: null, "ai-transfer": null };

/** R-61: the kind of evidence a signed source says, or null where the record does not say it. */
export const evidenceKindOf = (source: EvidenceSourceV4): ReplayEvidenceKind | null => {
  const kind = NOT_OBSERVED[source];
  return kind === undefined ? "observed" : kind;
};

/** Explanatory metadata only. The signed source, steps and hashes never change.
 * Never pass a private quote or the suggestion identifier to either player. */
export type ReplayAnnotation = {
  /** Document label only. No private metadata or claim of server verification. */
  studio?: "insert" | "continuation";
  /** R-9: the signed id of the recorded AI transfer that this change belongs to (source `ai-transfer`). */
  aiTransferId?: string;
  /** A whole version put back, or with `blockId` (R-205) one paragraph of it. */
  restore?: Pick<RestoreMark, "revision" | "restoredFromRevision"> & { blockId?: string };
  suggestion?: Pick<SuggestionMark, "beforeRevision" | "authorRole">;
  /** Whole minutes for the segment, never individual step times. Only the server determines lateness. */
  arrival?: { recorded: string; received: string; late: boolean };
};

export type ReplayChange = ReplayAnnotation & {
  /** 1 to N, in chain order. */
  index: number;
  sequence: number;
  kind: ReplayChangeKind;
  source: EvidenceSourceV2;
  /** PASTE-IZVOR: the editor's observation of an outside clipboard, on a `paste` only. */
  pasteExternal?: EvidencePasteExternalV4;
  /** Absent for metadata edits, citation edits and other steps that leave membership unchanged. */
  sourceChanges?: ReplaySourceChanges;
  /** One of several steps that write the sources in another order: the first of them, or one that belongs to it. */
  sourceOrder?: "start" | "continuation";
  /** Only verified differences in citation counts, grouped by paragraph and citation attributes. */
  citationChanges?: readonly ReplayCitationChange[];
  /** The text of footnotes and of table cells the step took out and put in, by the block that holds them. */
  footnoteChanges?: readonly ReplayFootnoteChange[];
  /** R-61 (D-44): read from the signed source; absent where the record does not say it. */
  evidenceKind?: ReplayEvidenceKind;
  /** The minutes of the segment (D-24); nothing finer. */
  minute: { from: string; to: string };
  blockIds: readonly string[];
  /** The index of the segment (in the record) that holds the change; sessions are ranges of these. */
  segment: number;
};

/** Before the change `beforeIndex`. A pause has no duration. */
export type ReplayMarker =
  | { kind: "pause"; beforeIndex: number }
  | { kind: "gap"; beforeIndex: number; resumed: boolean }
  /**
   * KR-V4-RESOLUTION (F4-EDI-R05-SRV): the segment starting at change
   * `beforeIndex` was committed over a conflict: its device kept its own text,
   * begun from revision `conflictBaseRevision`, over the revisions of another
   * device after it. Those stay in the chain; nothing was removed.
   */
  | { kind: "resolution"; beforeIndex: number; conflictBaseRevision: number }
  /**
   * OPORAVAK-SLANJA: the client that sent the segment starting at change `beforeIndex` said that steps before it were not
   * received. The chain itself is whole, so this is no `gap`: the replay goes on over the same document.
   */
  | { kind: "stepsNotReceived"; beforeIndex: number; interruption?: Interruption };

export type ReplayBlockChange = {
  index: number;
  before: string | null;
  after: string | null;
  removed: string;
  inserted: string;
};

export type ReplayTimelineFailure =
  | "invalid_segment"
  | "chain_mismatch"
  | "document_mismatch"
  | "invalid_document"
  | "unsupported_format"
  | "step_failed";

export type ReplayTimeline =
  | {
      ok: true;
      changes: readonly ReplayChange[];
      /** Verified segment identities, including the document and predecessor in the hashed bytes. */
      segmentHashes: readonly string[];
      markers: readonly ReplayMarker[];
      /** `stopped` when a break had no document to continue from. */
      end: "complete" | "stopped";
      /**
       * The editor's JSON of the document after change `index`; 0 is the
       * start. Every one is the result of verified steps; the one after the
       * last step of each event is the document of that event's verified hash.
       */
      documentAt(index: number): JcsJsonValue;
      /** The actual document before change 1..N, including the verified checkpoint after a gap. */
      documentBefore(index: number): JcsJsonValue;
      blockHistory(blockId: string): ReplayBlockChange[];
      /** The documents as plain data. */
      pack(): PackedDocuments;
    }
  /** `segment` is the index of the first segment that does not agree with the record, when one is known (R-73). */
  | ReplayTimelineRefusal;

export type ReplayTimelineRefusal = { ok: false; reason: ReplayTimelineFailure; segment?: number };

export type ReplayTimelineInput = {
  startDocument: string | null;
  /** Exact segment texts of the whole record, in chain order. */
  segments: readonly string[];
  head: EvidenceChainHeadV2 | null;
  resumeDocuments: Readonly<Record<string, string>>;
  /**
   * KR-V4-RESOLUTION: per hash of a segment of this record committed over a
   * conflict. A mark for no segment of the record gives no timeline.
   */
  resolutions?: Readonly<Record<string, ReplayResolution>>;
  restores?: Readonly<Record<string, RestoreMark>>;
  /** R-205: read beside the record; one that fits no change of it is left out and refuses nothing. */
  paragraphRestores?: Readonly<Record<string, ParagraphRestoreMark>>;
  suggestions?: Readonly<Record<string, SuggestionMark>>;
  arrivals?: Readonly<Record<string, ArrivalMark>>;
  stepsNotReceived?: Readonly<Record<string, StepsNotReceivedMark>>;
  /** P-01 (faculty configuration). */
  sessionBreakAboveMinutes: number;
};

/** How many segments of how many are checked; it says nothing of what they hold. */
export type ReplayProgress = (done: number, total: number) => void;
/** How the work is spread out; neither changes what is checked. */
export type ReplayPace = { readonly pause?: MainThreadPause; readonly progress?: ReplayProgress };

const MINUTE_MS = 60_000;

/**
 * The hash of revision 0 of a work whose steps have `transactionFormat`, or
 * `null` for a format the replay does not read: a record that starts there has
 * no history before it (INT-23). Without a revision 0 the record always counts
 * as starting later, never as complete.
 */
export function revisionZeroHashOf(transactionFormat: string): string | null {
  if (transactionFormat === EDIT_STEP_FORMAT_V1) return REVISION_ZERO_SHA256;
  if (transactionFormat === EDIT_STEP_FORMAT_V3) return REVISION_ZERO_V3_SHA256;
  if (transactionFormat === EDIT_STEP_FORMAT_V4) return REVISION_ZERO_V4_SHA256;
  if (transactionFormat === EDIT_STEP_FORMAT_V5) return REVISION_ZERO_V5_SHA256;
  return null;
}

function sourceChangesOf(step: EditStepV1 | EditStepV3 | EditStepV4, moved?: ReadonlySet<string>): ReplaySourceChanges | undefined {
  // A source written in another place never left the work (`sourceMoveRun`).
  if (moved && ((step.stepType === "sourceSet" && moved.has(step.source.id)) || (step.stepType === "sourceRemove" && moved.has(step.sourceId)))) return undefined;
  // applySourceStep has verified the old source hash for every replacement or removal.
  // Only a new id can pass sourceSet without that hash. No document scan is needed.
  if (step.stepType === "sourceSet" && !("removedSha256" in step)) return { added: [step.source.id], removed: [] };
  if (step.stepType === "sourceRemove") return { added: [], removed: [step.sourceId] };
  return undefined;
}

function kindOf(step: EditStepV1 | EditStepV3 | EditStepV4): ReplayChangeKind {
  if (step.stepType === "addMark" || step.stepType === "removeMark") return "format";
  // A source of the work set or removed (v3), or the cover set (v4), changes no text: structure.
  if (step.stepType !== "replace" || step.structure) return "structure";
  const inserts = (step.slice?.content.length ?? 0) > 0;
  if (step.to > step.from) return inserts ? "replace" : "delete";
  return "insert";
}

/** How many digests of one segment may wait for their comparison (ARH-R1). */
const MAX_DIGESTS_IN_FLIGHT = 32;

/** How often the end of a segment is read whole, with nothing kept from the documents before it (REPRO-BRZINA-WEB). */
export const WHOLE_DOCUMENT_EVERY_SEGMENTS = 50;

export async function buildReplayTimeline<TDocument>(
  input: ReplayTimelineInput,
  replayer: ReplayStepReplayer<TDocument>,
  { pause = noPause, progress }: ReplayPace = {},
): Promise<ReplayTimeline> {
  // Every segment is checked as a segment of the replayer's step format, the
  // one format of the record: a segment of any other is no segment of it.
  const chain = await verifyEvidenceChainV2(input.segments, input.head, replayer.transactionFormat as EvidenceStepFormat);
  if (!chain.ok) {
    return {
      ok: false, reason: chain.reason === "too_large" || chain.reason === "invalid_segment" ? "invalid_segment" : "chain_mismatch",
      ...(chain.index !== null && { segment: chain.index }),
    };
  }
  const segments = input.segments.map((text) => JSON.parse(text) as EvidenceSegmentV2);
  progress?.(0, segments.length);
  // KR-V4-RESOLUTION: each mark must name a segment of this verified record, and be exactly a keep_local mark.
  const marks = new Map<number, number>();
  const resolutionsByHash = replayResolutions(Object.hasOwn(input, "resolutions") ? input.resolutions : {}, segments.length);
  const annotations = replayMarks(input, segments.length);
  if (annotations === null || resolutionsByHash === null) return { ok: false, reason: "invalid_segment" };
  const resolutions = Object.entries(resolutionsByHash);
  const restores = Object.entries(annotations.restores);
  const suggestions = Object.entries(annotations.suggestions);
  const paragraphs = Object.entries(input.paragraphRestores ?? {});
  const arrivals = Object.entries(annotations.arrivals);
  const stepsNotReceived = Object.keys(annotations.stepsNotReceived);
  const notReceivedBefore = new Map<number, Interruption | undefined>();
  const atSegment = new Map<number, ReplayAnnotation>();
  const arrivalAt = new Map<number, NonNullable<ReplayAnnotation["arrival"]>>();
  if (resolutions.length + restores.length + paragraphs.length + suggestions.length + arrivals.length + stepsNotReceived.length > 0) {
    const hashes = await Promise.all(input.segments.map((text) => sha256WebCrypto(text)));
    const byHash = new Map(hashes.map((hash, i) => [hash, i]));
    for (const [hash, mark] of resolutions) {
      const at = byHash.get(hash) ?? -1;
      if (at < 0) {
        return { ok: false, reason: "invalid_segment" };
      }
      marks.set(at, mark.conflictBaseRevision);
    }
    for (const [hash, { revision, restoredFromRevision }] of restores) {
      const at = byHash.get(hash);
      // Mirror the server's restoreShaped: typing old text is not a restore.
      if (at === undefined || segments[at]?.events.at(-1)?.source !== "unattributed") {
        return { ok: false, reason: "invalid_segment" };
      }
      atSegment.set(at, { restore: { revision, restoredFromRevision } });
    }
    for (const [hash, { revision, restoredFromRevision, blockId }] of paragraphs) {
      const at = byHash.get(hash);
      if (at === undefined || atSegment.has(at) || segments[at]?.events.at(-1)?.source !== "unattributed") continue;
      atSegment.set(at, { restore: { revision, restoredFromRevision, blockId } });
    }
    for (const [hash, { beforeRevision, authorRole }] of suggestions) {
      const at = byHash.get(hash);
      if (at === undefined) return { ok: false, reason: "invalid_segment" };
      atSegment.set(at, { ...atSegment.get(at), suggestion: { beforeRevision, authorRole } });
    }
    for (const hash of stepsNotReceived) {
      const at = byHash.get(hash);
      if (at === undefined) return { ok: false, reason: "invalid_segment" };
      notReceivedBefore.set(at, annotations.stepsNotReceived![hash]!.interruption);
    }
    for (const [hash, { receivedAt, late }] of arrivals) {
      const at = byHash.get(hash);
      if (at === undefined) return { ok: false, reason: "invalid_segment" };
      arrivalAt.set(at, { recorded: segments[at]!.observedEndedAt, received: receivedAt, late });
    }
  }

  const changes: ReplayChange[] = [];
  const markers: ReplayMarker[] = [];
  // The document before and after each change, by index; structure is shared between them.
  const before: TDocument[] = [];
  const documents: TDocument[] = [];
  // ARH-R1: the positions in `changes` of the changes that touched each block, built once, so a block's history reads
  // only its own changes instead of filtering every change of the record (O(B×N) for all blocks of a long work).
  const byBlock = new Map<string, number[]>();
  let end: "complete" | "stopped" = "complete";
  let reading = 0;
  const refused = (reason: ReplayTimelineFailure): ReplayTimelineRefusal => ({ ok: false, reason, segment: reading });

  /** The document of exactly these bytes, `null` when they are not under `hash`, "invalid" when not a document. */
  async function loadExact(text: string, hash: string): Promise<TDocument | null | "invalid"> {
    if ((await sha256WebCrypto(text)) !== hash) return null;
    try {
      const document = replayer.load(JSON.parse(text) as JcsJsonValue);
      // The model must give back exactly these bytes, or the steps run on another document.
      return canonicalizeJcs(replayer.toCanonical(document)) === text ? document : "invalid";
    } catch {
      return "invalid";
    }
  }

  try {
    let current: TDocument | null = null;
    const first = segments[0];
    if (first !== undefined) {
      if (input.startDocument === null) return refused("document_mismatch");
      const start = await loadExact(input.startDocument, first.initialDocumentHash);
      if (start === null) return refused("document_mismatch");
      if (start === "invalid") return refused("invalid_document");
      current = start;
      documents.push(start);
      // A record that does not begin at revision 0 and event 1 has history before it that is not here.
      if (first.sequenceFrom !== 1 || first.initialDocumentHash !== revisionZeroHashOf(replayer.transactionFormat)) {
        markers.push({ kind: "gap", beforeIndex: 1, resumed: true });
      }
    }

    for (const [segmentIndex, segment] of segments.entries()) {
      reading = segmentIndex;
      if (segment.captureContext.transactionFormat !== replayer.transactionFormat) {
        return refused("unsupported_format");
      }
      const previous = segments[segmentIndex - 1];
      if (previous !== undefined) {
        const nextIndex = changes.length + 1;
        const broken =
          segment.sequenceFrom !== previous.sequenceTo + 1 ||
          segment.initialDocumentHash !== previous.finalDocumentHash;
        if (broken) {
          if (segment.initialDocumentHash !== previous.finalDocumentHash) {
            const text = input.resumeDocuments[segment.initialDocumentHash];
            const resumed = text === undefined ? null : await loadExact(text, segment.initialDocumentHash);
            if (resumed === "invalid") return refused("invalid_document");
            markers.push({ kind: "gap", beforeIndex: nextIndex, resumed: resumed !== null });
            if (resumed === null) {
              // The replay ends here, so this is its last document: read whole, like the end of a record.
              const last = canonicalizeJcs(replayer.toCanonical(current as TDocument));
              if ((await sha256WebCrypto(last)) !== previous.finalDocumentHash) return { ok: false, reason: "document_mismatch" };
              end = "stopped";
              break;
            }
            current = resumed;
          } else {
            markers.push({ kind: "gap", beforeIndex: nextIndex, resumed: true });
          }
        } else {
          const apart = Date.parse(segment.observedStartedAt) - Date.parse(previous.observedEndedAt);
          if (apart > input.sessionBreakAboveMinutes * MINUTE_MS) markers.push({ kind: "pause", beforeIndex: nextIndex });
        }
      }
      const conflictBaseRevision = marks.get(segmentIndex);
      if (conflictBaseRevision !== undefined) {
        markers.push({ kind: "resolution", beforeIndex: changes.length + 1, conflictBaseRevision });
      }
      if (notReceivedBefore.has(segmentIndex)) {
        const interruption = notReceivedBefore.get(segmentIndex);
        markers.push({ kind: "stepsNotReceived", beforeIndex: changes.length + 1, ...(interruption && { interruption }) });
      }

      // The accepted suggestion binds the segment's exact initial and final
      // documents. A restore describes only its final unattributed event.
      const annotation = atSegment.get(segmentIndex);
      const arrival = arrivalAt.get(segmentIndex);
      if (annotation && !segment.events.at(-1)?.steps.length) return refused("invalid_segment");
      // ARH-R1: every event's document is still hashed and compared with its recorded hash; the digests run beside the
      // steps and are compared together, every MAX_DIGESTS_IN_FLIGHT events and at the segment's end. Nothing is given
      // out before that comparison.
      const recordedHashes: string[] = [];
      const digests: Promise<string>[] = [];
      /** `failure`, unless an event before it already missed its recorded hash: the first failure of the record wins. */
      const settle = async <T>(failure: T): Promise<T | ReplayTimelineRefusal> => {
        const hashes = await Promise.all(digests);
        return hashes.every((hash, i) => hash === recordedHashes[i]) ? failure : refused("document_mismatch");
      };
      try {
        for (const event of segment.events) {
          // The format check above makes this the format of the segment.
          const parsed = parseEditSteps(replayer.transactionFormat, event.steps) as
            | { ok: true; steps: (EditStepV1 | EditStepV3 | EditStepV4)[] }
            | { ok: false };
          if (!parsed.ok) return await settle(refused("step_failed"));
          // A closed paste of blocks is recorded as one replace followed by
          // nodeId assignments. They must not count as separate Studio imports.
          let assigningStudioIds = false;
          const evidenceKind = evidenceKindOf(event.source);
          let step = 0;
          let move: SourceMoveRun | null = null;
          for await (const applied of replayer.steps(current as TDocument, event)) {
            const recorded = parsed.steps[step];
            if (recorded === undefined) return await settle(refused("step_failed"));
            if (move !== null && step >= move.end) move = null;
            const movedOn: boolean = move !== null;
            // Only from the first removal of a run: the rest of one that is no move can look like a move of fewer sources.
            const startsRun = recorded.stepType === "sourceRemove" && parsed.steps[step - 1]?.stepType !== "sourceRemove";
            if (move === null && startsRun && replayer.sourceIds) {
              move = sourceMoveRun(replayer.sourceIds(current as TDocument), parsed.steps, step);
            }
            step++;
            const sourceChanges = sourceChangesOf(recorded, move?.moved);
            const studioInsert = !annotation && isStudioInsertion(event.source, recorded);
            const studioPart: boolean = assigningStudioIds && (
              (recorded.stepType === "attr" && recorded.attr === "nodeId") ||
              (recorded.stepType === "replace" && !recorded.slice && recorded.to - recorded.from === 2)
            );
            assigningStudioIds = studioInsert || studioPart;
            before.push(current as TDocument);
            current = applied.document;
            documents.push(current);
            for (const blockId of new Set(applied.blockIds)) {
              const positions = byBlock.get(blockId);
              if (positions === undefined) byBlock.set(blockId, [changes.length]);
              else positions.push(changes.length);
            }
            changes.push({
              index: changes.length + 1,
              sequence: event.sequence,
              kind: kindOf(recorded),
              ...(sourceChanges && { sourceChanges }),
              ...(move && { sourceOrder: movedOn ? "continuation" as const : "start" as const }),
              source: event.source,
              ...("pasteExternal" in event && { pasteExternal: event.pasteExternal as EvidencePasteExternalV4 }),
              ...("aiTransferId" in event && { aiTransferId: event.aiTransferId as string }),
              ...(studioInsert ? { studio: "insert" as const } : studioPart ? { studio: "continuation" as const } : {}),
              ...(evidenceKind !== null && { evidenceKind }),
              minute: { from: segment.observedStartedAt, to: segment.observedEndedAt },
              blockIds: [...applied.blockIds],
              ...(applied.citationChanges && { citationChanges: applied.citationChanges }),
              ...(applied.footnoteChanges && { footnoteChanges: applied.footnoteChanges }),
              segment: segmentIndex,
              ...(annotation?.suggestion && { suggestion: annotation.suggestion }),
              ...(arrival && { arrival }),
              ...(annotation?.restore && event === segment.events.at(-1) &&
                (annotation.restore.blockId === undefined || applied.blockIds.includes(annotation.restore.blockId)) && { restore: annotation.restore }),
            });
          }
          if (step !== parsed.steps.length) return refused("document_mismatch");
          const reached = current as TDocument;
          const whole = event === segment.events.at(-1) &&
            (segmentIndex === segments.length - 1 || (segmentIndex + 1) % WHOLE_DOCUMENT_EVERY_SEGMENTS === 0);
          const digest = replayer.canonicalBytes && !whole
            ? sha256BytesWebCrypto(replayer.canonicalBytes(reached))
            : sha256WebCrypto(canonicalizeJcs(replayer.toCanonical(reached)));
          // Awaited in `settle`; until then a rejection must not count as unhandled.
          digest.catch(() => undefined);
          digests.push(digest);
          recordedHashes.push(event.afterDocumentHash);
          // A long segment must not hold the text of every event at once, nor keep the page from responding.
          if (digests.length >= MAX_DIGESTS_IN_FLIGHT) {
            const mismatch = await settle(null);
            if (mismatch !== null) return mismatch;
            digests.length = 0;
            recordedHashes.length = 0;
          }
          await pause();
        }
      } catch (error) {
        const earlier = await settle(null);
        if (earlier !== null) return earlier;
        throw error;
      }
      const mismatch = await settle(null);
      if (mismatch !== null) return mismatch;
      progress?.(segmentIndex + 1, segments.length);
    }
  } catch (error) {
    return refused(error instanceof EvidenceContentNotSupportedV2 ? "unsupported_format" : "step_failed");
  }

  const at = (index: number): TDocument => {
    if (!Number.isSafeInteger(index) || index < 0 || index >= documents.length) {
      throw new RangeError("replay: no change with that index");
    }
    return documents[index]!;
  };
  return {
    ok: true,
    changes,
    // The verified chain already bound each digest to the next segment, the last to the head.
    segmentHashes: segments.map((_, i) => segments[i + 1]?.predecessorSegmentHash ?? chain.head!.segmentHash),
    markers,
    end,
    documentAt: (index) => replayer.toView(at(index)),
    documentBefore: (index) => {
      if (!Number.isSafeInteger(index) || index < 1 || index > before.length) {
        throw new RangeError("replay: no change with that index");
      }
      return replayer.toView(before[index - 1]!);
    },
    blockHistory: (blockId) =>
      (byBlock.get(blockId) ?? [])
        .map((position) => changes[position]!)
        .map((change) => {
          // Each change records its preceding document in the same iteration.
          const prior = replayer.blockText(before[change.index - 1]!, blockId);
          const after = replayer.blockText(at(change.index), blockId);
          return { index: change.index, before: prior, after, ...difference(prior ?? "", after ?? "") };
        }),
    pack: () => packDocuments(documents, before, byBlock, replayer.parts),
  };
}

type FinishedTimeline = Extract<ReplayTimeline, { ok: true }>;
/** A finished timeline as plain data. */
export type PackedTimeline = Pick<FinishedTimeline, "ok" | "changes" | "segmentHashes" | "markers" | "end"> & { readonly documents: PackedDocuments };

export function packTimeline({ ok, changes, segmentHashes, markers, end, pack }: FinishedTimeline): PackedTimeline {
  return { ok, changes, segmentHashes, markers, end, documents: pack() };
}

/** The timeline that was packed; `null` when `value` is not one. */
export function openTimeline(value: object): FinishedTimeline | null {
  const { ok, changes, segmentHashes, markers, end, documents: packed } = value as Partial<Record<keyof PackedTimeline, unknown>>;
  if (ok !== true || (end !== "complete" && end !== "stopped") || !Array.isArray(changes) || !Array.isArray(markers)) return null;
  if (!Array.isArray(segmentHashes) || !segmentHashes.every(hash => typeof hash === "string" && /^[0-9a-f]{64}$/.test(hash))) return null;
  const documents = openDocuments(packed);
  if (documents === null) return null;
  // One change for every document after the first, in order, or the two are not of one record.
  const { before } = packed as PackedDocuments;
  if (changes.length !== before.length || changes.some((change: { index?: unknown } | null, i) => change?.index !== i + 1)) return null;
  return {
    ok, changes: changes as ReplayChange[], segmentHashes, markers: markers as ReplayMarker[], end,
    documentAt: documents.documentAt,
    documentBefore: documents.documentBefore,
    blockHistory: (blockId) =>
      documents.blockTexts(blockId).map((change) => ({ ...change, ...difference(change.before ?? "", change.after ?? "") })),
    pack: () => packed as PackedDocuments,
  };
}
