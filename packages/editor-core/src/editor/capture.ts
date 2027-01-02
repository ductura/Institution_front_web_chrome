/**
 * Capture of evidence segment v2 from editor transactions (F-8 step 3d-1,
 * DAN-37; contract: #178 `issuecomment-6265571198`).
 *
 * Pure: no DOM, no journal, no network. The caller hands over each change
 * the editor applied (a transaction and the ones appended to it) with the
 * source already decided, and asks for a segment when the drain needs one.
 *
 * - Every step is the ProseMirror step's own JSON plus `removedSha256` where
 *   the format asks for it (BACKEND 4.1, B-12), and must pass `parseEditSteps`;
 *   the parser's canonical copy is what goes into the segment.
 * - One event is every change of one source until 400 ms pass without one,
 *   and never spans 30 s or more, so no segment does (D-24).
 * - The segment carries no time finer than a minute (D-24). The time of each
 *   step goes into a separate timing record bound to the segment by its hash
 *   (D-56 condition 3, D-143), which this module returns and never sends.
 * - A change that does not start from the document the last one ended in is
 *   a gap: the recorder stops and builds nothing more, never a segment with a
 *   hole in it. An event that cannot be built stops it the same way. The
 *   events closed before the failure still come out (F-104 t. 1).
 * - How each step is written, ids included, is `capture-rewrite.ts` (F-8
 *   step 3d-1b, DAN-282; contract #476 `issuecomment-6383232090`).
 */

import { Fragment, Slice, type Node as PmNode, type Schema } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import { AttrStep, ReplaceStep, Step } from "@tiptap/pm/transform";

import { EDIT_STEP_FORMAT_V1, parseEditSteps } from "../document/document/edit-step";
import type { DocumentSource } from "../document/document/schema";
import { exceedsEvidenceSegmentLimit } from "../document/forensics/evidence-chain-v2";
import {
  canonicalEvidenceSegment,
  EVIDENCE_CANONICALIZATION_V2,
  EVIDENCE_HASH_ALGORITHM_V2,
  evidenceSchemaForEvents,
  type EvidenceEventV3,
  type EvidenceEventV4,
  type EvidenceSegment,
  type EvidenceSource,
} from "../document/forensics/evidence-segment-v2";
import { canonicalizeJcs, type JcsJsonValue } from "../document/forensics/jcs";
import { sourceListChange } from "../document/document/source-order";
import { sha256WebCrypto } from "../document/forensics/crypto";
import { removedRangeCanonical, removesContent, withoutNullStyle } from "../document/forensics/replay/edit-steps-v1-rules";
import { checkContentStepV4, removesContentV4 } from "../document/forensics/replay/edit-steps-v4-rules";
import { withoutMisplacedAppendix } from "./kept-fields";
import { academicStepFormat, mapStepAtoms, unmarkInlineAtoms, type AcademicSchemaVersion } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { withoutEmptyMarkAttrs } from "../document/forensics/replay/mark-attrs";

import { blockSteps, putsOnlyNew } from "./capture-blocks";
import { lastBlockSteps, writtenSteps } from "./capture-rewrite";
import { nodeIdFixesOf } from "./identity";
import { stepParts } from "./step-parts";
import { storableText } from "./storable-text";
import type { PasteClaim } from "./paste-claim";
import { computeInThread, replayerFor, type DocumentDigest, type EvidenceCompute } from "./evidence-compute";
import { browserIdle, IDLE_TIMEOUT_MS, noPause, type IdleDeadlineLike, type IdleScheduler, type MainThreadPause } from "./main-thread-pause";

/** Quiet time that closes an event, the same as the local save debounce. */
export const EVENT_QUIET_MS = 400;
/** PERF-11B: idle work starts another change only while this much of the idle period is left. */
const IDLE_WORK_MIN_MS = 4;
/** Most events in one segment (the validator's limit). */
export const MAX_SEGMENT_EVENTS = 5000;
/** Every segment, from its first change to its last, spans less than this (D-24: at most 30 s). */
export const MAX_SEGMENT_SPAN_MS = 30_000;

/** One change the editor applied: a transaction and those appended to it. */
export type CapturedChange = {
  steps: readonly Step[];
  /** The document before each step (`tr.docs` of every transaction, in order). */
  docs: readonly PmNode[];
  /** The document after the last step. */
  after: PmNode;
  source: EvidenceSource;
  /** Epoch milliseconds when the change entered the editor. */
  at: number;
  /**
   * ED-D-PRIHVATI: the transfer record the server created for the assistant's text this change puts into
   * the work. Only a v4 recorder writes it, as an `ai-transfer` event of its own (evidence segment v4).
   */
  aiTransfer?: AiTransferBinding;
  /** PASTE-IZVOR: what the editor read from the clipboard of this paste; written on a `paste` event only. */
  paste?: PasteClaim;
  /** A verified Studio receipt. Only the binding is written, never private Studio history. */
  studioImport?: StudioImportBinding;
};

export type StudioImportBinding = { readonly importId: string; readonly importManifestSha256: string };

/** The id and hash of one transfer record (`work.ai-transfer.post`); never its text. */
export type AiTransferBinding = { readonly aiTransferId: string; readonly aiTransferSha256: string };

/** The time of every step, apart from the segment (D-56 condition 3, D-143). */
export type SegmentTiming = {
  segmentHash: string;
  sequenceFrom: number;
  /** Per event, milliseconds from `observedStartedAt` for each step; never falling. */
  events: { sequence: number; stepOffsetsMs: number[] }[];
};

export type BuiltSegment = {
  segment: EvidenceSegment;
  /** Exact JCS bytes of the segment and their hash. */
  bytes: Uint8Array;
  sha256: string;
  /** Exact JCS bytes of the document after the last event (`finalDocumentHash`). */
  document: Uint8Array;
  timing: SegmentTiming;
  /** How many closed events went into this segment. */
  eventCount: number;
  /** How many of the changes given to `record`, counted from the recorder's first, end with this segment: those that wrote nothing count too. */
  changeCount: number;
};

export type SegmentContext = {
  documentId: string;
  sessionId: string;
  segmentId: string;
  evidenceProfileId: string;
  sequenceFrom: number;
  predecessorSegmentHash: string | null;
};

export type CaptureFailure = "gap" | "unsupported_step" | "block_identity" | "too_large";

export class CaptureError extends Error {
  constructor(readonly code: CaptureFailure) {
    super(`evidence capture: ${code}`);
    this.name = "CaptureError";
  }
}

/**
 * The change of a transaction and those appended to it (the `transaction`
 * event of the editor), with the source of the transaction that started it:
 * an appended step (a block id, storable text) is a consequence of that one.
 */
export function changeOf(
  transactions: readonly Transaction[],
  source: EvidenceSource,
  at: number,
): CapturedChange {
  const steps: Step[] = [];
  const docs: PmNode[] = [];
  for (const tr of transactions) {
    steps.push(...tr.steps);
    docs.push(...tr.docs);
  }
  return { steps, docs, after: transactions[transactions.length - 1]!.doc, source, at };
}

type RawEvent = {
  source: EvidenceSource;
  changes: CapturedChange[];
  /** The number of its last change among all the changes given to `record`. */
  until: number;
  aiTransfer?: AiTransferBinding;
  studioImport?: StudioImportBinding;
  paste?: PasteClaim;
};

const MINUTE_MS = 60_000;
const encoder = new TextEncoder();
const minute = (at: number) => new Date(Math.floor(at / MINUTE_MS) * MINUTE_MS).toISOString();
const firstAt = (event: RawEvent) => event.changes[0]!.at;
const lastAt = (event: RawEvent) => event.changes[event.changes.length - 1]!.at;

/**
 * `removedSha256` of BACKEND 4.1: SHA-256 of the JCS form of
 * `document.slice(from, to).toJSON()` on the document right before the step (`removedRangeCanonical`).
 */
export async function removedSliceSha256(document: PmNode, from: number, to: number): Promise<string> {
  return sha256WebCrypto(removedRangeCanonical(document, from, to));
}

type CaptureVersion = 1 | AcademicSchemaVersion;

const sourceIds = (sources: readonly DocumentSource[]) => sources.map((source) => (source as DocumentSource | null)?.id ?? "");

/** Source steps keep the order of surviving records and append new ones; another order is written by `sourceListChange`. */
async function sourceSteps(before: readonly DocumentSource[], after: readonly DocumentSource[]): Promise<JcsJsonValue[]> {
  const next = new Map<string, DocumentSource>(after.map((source) => [source.id, source]));
  if (next.size !== after.length) throw new CaptureError("unsupported_step");
  const { removed, appended } = sourceListChange(sourceIds(before), sourceIds(after));
  const leaves = new Set<string>(removed);
  const steps: JcsJsonValue[] = [];
  for (const source of before) {
    const canonical = canonicalizeJcs(source);
    const replacement = leaves.has(source.id) ? undefined : next.get(source.id);
    if (replacement && canonicalizeJcs(replacement) === canonical) continue;
    const removedSha256 = await sha256WebCrypto(canonical);
    steps.push(replacement
      ? { stepType: "sourceSet", source: replacement as JcsJsonValue, removedSha256 }
      : { stepType: "sourceRemove", sourceId: source.id, removedSha256 });
  }
  for (const id of appended) steps.push({ stepType: "sourceSet", source: next.get(id) as JcsJsonValue });
  return steps;
}

/** Whether the change leaves the sources it keeps in another order (an undone removal, an earlier version put back). */
function movesSources(change: CapturedChange): boolean {
  const before = change.docs[0]!.attrs.sources as readonly DocumentSource[] | undefined;
  const after = change.after.attrs.sources as readonly DocumentSource[] | undefined;
  if (before === after || !Array.isArray(before) || !Array.isArray(after)) return false;
  return sourceListChange(sourceIds(before), sourceIds(after)).moved.size > 0;
}

/** The document attributes written whole, and the step of each (contract v4 §9, point 7; v5 §9). */
const WHOLE_VALUE_STEPS = new Map([["cover", "coverSet"], ["paragraphStyles", "paragraphStylesSet"]]);

/**
 * The cover is a document attribute, so a change of it is a `docAttr` step;
 * the format writes it whole, with the hash of the old one (contract v4 §9,
 * point 7). The editor holds `null` for no cover. A cover set to the one it
 * already is changes nothing and is not written (the replayer refuses it as
 * `step_changes_nothing`), like any other step that changes nothing: a stored
 * document put into the sheet (`replaceWithStoredDocumentV4`, the kept text
 * of a conflict) always sets the cover (KR-V4-WEB, review of web#1196). The
 * paragraph styles of v5 are written the same way.
 */
async function wholeValueStep(attr: string, before: unknown, after: unknown): Promise<JcsJsonValue | null> {
  const old = before === null || before === undefined ? null : canonicalizeJcs(before as JcsJsonValue);
  const next = after === null || after === undefined ? null : canonicalizeJcs(after as JcsJsonValue);
  if (old === next) return null;
  return {
    stepType: WHOLE_VALUE_STEPS.get(attr)!,
    ...(next === null ? {} : { [attr]: after as JcsJsonValue }),
    ...(old === null ? {} : { removedSha256: await sha256WebCrypto(old) }),
  };
}

/** As `coverStep`, for the macros of the work (server v5 §9). */
async function formulaMacrosStep(before: unknown, after: unknown): Promise<JcsJsonValue | null> {
  const old = before === null || before === undefined ? null : canonicalizeJcs(before as JcsJsonValue);
  const next = after === null || after === undefined ? null : canonicalizeJcs(after as JcsJsonValue);
  if (old === next) return null;
  return {
    stepType: "formulaMacrosSet",
    ...(next === null ? {} : { formulaMacros: after as JcsJsonValue }),
    ...(old === null ? {} : { removedSha256: await sha256WebCrypto(old) }),
  };
}

/**
 * Every step of one change as the format writes it (`writtenSteps`), applied
 * as written to the document the server's replayer will hold, which must end
 * as the editor's: otherwise the change is refused here, never sent as a
 * segment the server would refuse.
 *
 * - The identity plugin's steps are not written as they are. At the end of
 *   the change every block still without an id gets the one the plugin
 *   decided, by an `attr` step (owner decision 3), and a block whose id is
 *   another than the plugin's refuses the change: an id is never guessed or
 *   taken from another block.
 * - `removedSha256` and `structure` follow BACKEND 4.1 on that document; a
 *   range whose hash cannot be computed (half of a surrogate pair) refuses
 *   the change.
 * - A change of the text refused in the form of its own steps is written block
 *   by block (`blockSteps`), under the same checks: by ids and text, or by the
 *   maps of its own steps, so that only what the change brought is put in.
 */
async function changeSteps(change: CapturedChange, version: CaptureVersion): Promise<JcsJsonValue[]> {
  const inFormat = (steps: JcsJsonValue[]) => {
    const parsed = parseEditSteps(academicStepFormat[version as AcademicSchemaVersion], steps);
    if (!parsed.ok && parsed.code !== "too_large") throw new CaptureError("unsupported_step");
    return steps;
  };
  try {
    const steps = await checkedSteps(change, version);
    return version >= 4 && steps.some(bringsBlocks) ? inFormat(steps) : steps;
  } catch (error) {
    const before = change.docs[0]!;
    if (version < 4 || !(error instanceof CaptureError) || error.code !== "unsupported_step" || !before.hasMarkup(change.after.type, change.after.attrs)) throw error;
    let byText: Record<string, unknown>[] | null = null;
    let refused: unknown = error;
    const checkedByText = async (written: Record<string, unknown>[]) => {
      try {
        return await checkedSteps(change, version, written);
      } catch (failure) {
        if (failure instanceof CaptureError) refused = failure;
        return null;
      }
    };
    try {
      const written = blockSteps(before, change.after);
      const only = putsOnlyNew(before, change.after, change.steps, written);
      const steps = only ? await checkedByText(written) : null;
      if (steps !== null) return steps;
      if (!only) byText = written;
    } catch (failure) {
      if (failure instanceof CaptureError) refused = failure;
    }
    try {
      return inFormat(await checkedSteps(change, version, blockSteps(before, change.after, change.steps)));
    } catch {
      const steps = byText && await checkedByText(byText);
      if (steps !== null) return steps;
      throw refused;
    }
  }
}

/** A step with blocks in its slice: only those can have a form that ends in the right document and is still not the format's. */
function bringsBlocks(step: JcsJsonValue): boolean {
  const content = (step as { slice?: { content?: { type?: unknown }[] } }).slice?.content;
  return content !== undefined && content.some((item) => item.type !== "text");
}

/** The replayer's own rules for a step with blocks in its slice, on the document it will hold: one they refuse is not written. */
function checkBlocks(doc: PmNode, json: Record<string, unknown>): void {
  try {
    // The claim of a removed range is its hash, computed here from the same bytes.
    for (const _claim of checkContentStepV4(doc, json as Parameters<typeof checkContentStepV4>[1])) continue;
  } catch {
    throw new CaptureError("unsupported_step");
  }
}

/** Text the format refuses in a written step: a zero character or half of a pair (storable-text.ts). */
function hasUnstorableText(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasUnstorableText);
  if (typeof value !== "object" || value === null) return false;
  const { text, content } = value as { text?: unknown; content?: unknown };
  return (typeof text === "string" && storableText(text) !== text) || hasUnstorableText(content);
}

/** The steps of `changeSteps` in one form: the change's own steps rewritten, or `byBlocks` in their place. */
async function checkedSteps(change: CapturedChange, version: CaptureVersion, byBlocks?: Record<string, unknown>[]): Promise<JcsJsonValue[]> {
  const steps: JcsJsonValue[] = [];
  let doc = change.docs[0]!;
  const apply = (json: Record<string, unknown>) => {
    // The format takes no such text, though the editor repairs it in its next step: the blocks are written as they became.
    if (hasUnstorableText(json.slice)) throw new CaptureError("unsupported_step");
    let next: PmNode | null;
    if ("slice" in json) json.slice = withoutMisplacedAppendix(json.slice);
    try {
      next = Step.fromJSON(doc.type.schema, json).apply(doc).doc;
    } catch {
      throw new CaptureError("unsupported_step");
    }
    if (!next) throw new CaptureError("unsupported_step");
    // A step that changes nothing (a selection replaced by the same content,
    // a block given the type it has) is refused by the replayer
    // (`step_changes_nothing`, `replace_around_unchanged`): not written.
    if (next.eq(doc)) return;
    if (version !== 1) {
      next = unmarkInlineAtoms(next);
      if ("slice" in json) json.slice = mapStepAtoms(doc.type.schema, json.slice, false);
      if ("mark" in json) json.mark = mapStepAtoms(doc.type.schema, json.mark, false);
    }
    if (version >= 4 && bringsBlocks(json as JcsJsonValue)) checkBlocks(doc, json);
    doc = next;
    const stored = "slice" in json ? { ...json, slice: withoutNullStyle(json.slice) } : json;
    steps.push((version >= 4 ? withoutEmptyMarkAttrs(stored) : stored) as JcsJsonValue);
  };
  const write = async (written: Record<string, unknown>[]) => {
    for (const json of written) {
      const { stepType, from, to, structure } = json;
      if (stepType === "replace" && typeof from === "number" && typeof to === "number" && from < to && structure !== true) {
        if ((version >= 4 ? removesContentV4 : removesContent)(doc, from, to)) json.removedSha256 = await removedSliceSha256(doc, from, to);
        else json.structure = true;
      }
      apply(json);
    }
  };
  if (byBlocks) await write(byBlocks);
  const own = byBlocks ? [] : change.steps.filter((step) => nodeIdFixesOf(step) === null).flatMap(stepParts);
  for (let index = 0; index < own.length; index++) {
    const step = version >= 4 ? asWritable(doc, own[index]!) : own[index]!;
    let json: Record<string, unknown>;
    try {
      json = step.toJSON() as Record<string, unknown>;
    } catch {
      // A step of the editor's own without a written form (`RepairRuns`).
      throw new CaptureError("unsupported_step");
    }
    if (version >= 4 && json.stepType === "docAttr" && WHOLE_VALUE_STEPS.has(json.attr as string)) {
      const attr = json.attr as string;
      const written = await wholeValueStep(attr, doc.attrs[attr], json.value);
      if (written !== null) steps.push(written);
      const next = step.apply(doc).doc;
      if (!next) throw new CaptureError("unsupported_step");
      doc = next;
      continue;
    }
    if (version === 5 && json.stepType === "docAttr" && json.attr === "formulaMacros") {
      const written = await formulaMacrosStep(doc.attrs.formulaMacros, json.value);
      if (written !== null) steps.push(written);
      const next = step.apply(doc).doc;
      if (!next) throw new CaptureError("unsupported_step");
      doc = next;
      continue;
    }
    if (version === 5 && json.stepType === "docAttr" && json.attr === "bibliographyGroups") {
      // One value, so no hash of the old one; setting what is already set is not written.
      const value = json.value ?? null;
      if ((doc.attrs.bibliographyGroups ?? null) !== value) {
        steps.push({ stepType: "bibliographyGroupsSet", ...(value === null ? {} : { bibliographyGroups: value as string }) });
      }
      const next = step.apply(doc).doc;
      if (!next) throw new CaptureError("unsupported_step");
      doc = next;
      continue;
    }
    if (version !== 1 && json.stepType === "docAttr" && json.attr === "sources" && Array.isArray(json.value)) {
      steps.push(...await sourceSteps(doc.attrs.sources as DocumentSource[], json.value as DocumentSource[]));
      const next = step.apply(doc).doc;
      if (!next) throw new CaptureError("unsupported_step");
      doc = next;
      continue;
    }
    const next = version >= 4 ? own[index + 1] : undefined;
    let taken: Record<string, unknown>[] | null = null;
    try {
      taken = next === undefined ? null : lastBlockSteps(doc, json, next.toJSON() as Record<string, unknown>, change.after.lastChild?.attrs.nodeId);
    } catch {
      throw new CaptureError("unsupported_step");
    }
    if (taken !== null) index += 1;
    for (const editorStep of taken ?? [json]) {
      let written: Record<string, unknown>[];
      try {
        written = writtenSteps(doc, editorStep);
      } catch {
        throw new CaptureError("unsupported_step");
      }
      await write(written);
    }
  }
  if (doc.childCount !== change.after.childCount) throw new CaptureError("unsupported_step");
  // v4 holds ids on blocks at any depth (a paragraph in a box, an atom block).
  // Both trees are walked side by side (child i against child i): `doc.nodeAt(pos)` for every block searched the
  // children from the start each time, a pass over the whole chapter per block (ZEL-WEB-EDITOR-LATENCIJA). A block
  // whose peer is missing or of another kind is refused as before; any other difference fails `doc.eq` below.
  const fixes: { pos: number; id: unknown; held: unknown }[] = [];
  const collect = (after: PmNode, held: PmNode, start: number, deep: boolean): void => {
    if (held.childCount !== after.childCount) throw new CaptureError("unsupported_step");
    let pos = start;
    for (let index = 0; index < after.childCount; index++) {
      const block = after.child(index);
      const peer = held.child(index);
      if (!block.isInline) {
        if (peer.type !== block.type || peer.nodeSize !== block.nodeSize) throw new CaptureError("unsupported_step");
        fixes.push({ pos, id: block.attrs.nodeId, held: peer.attrs.nodeId });
        if (deep) collect(block, peer, pos + 1, true);
      }
      pos += block.nodeSize;
    }
  };
  collect(change.after, doc, 0, version >= 4);
  for (const { pos, id, held } of fixes) {
    if (held === id) continue;
    if (held !== null || typeof id !== "string") throw new CaptureError("unsupported_step");
    apply({ stepType: "attr", pos, attr: "nodeId", value: id });
  }
  if (!doc.eq(change.after)) throw new CaptureError("unsupported_step");
  return steps;
}

/**
 * The form writes an `attr` step for a block's id only. A new attribute of a picture (its group)
 * is written as the replacement of the picture by itself with the attribute, which keeps its id.
 */
function asWritable(doc: PmNode, step: Step): Step {
  if (!(step instanceof AttrStep) || step.attr === "nodeId") return step;
  const node = doc.nodeAt(step.pos);
  if (node?.type.name !== "image") return step;
  const changed = node.type.create({ ...node.attrs, [step.attr]: step.value }, null, node.marks);
  return new ReplaceStep(step.pos, step.pos + node.nodeSize, new Slice(Fragment.from(changed), 0, 0));
}

/** Hash of the canonical form of a document; a block without its own id is refused, never given one. */
async function documentDigest(
  document: PmNode, version: CaptureVersion, pause: MainThreadPause, compute: EvidenceCompute,
): Promise<DocumentDigest> {
  await pause();
  // PERF-6: only `toJSON` needs the node; the projection and the hash may run in the worker.
  const digest = await compute.digest(document.toJSON(), version);
  if (digest === null) throw new CaptureError("block_identity");
  return digest;
}

/** What a build reads of the recorder: the steps of a change and the digest of a document, each made once. */
type BuildWork = {
  steps(change: CapturedChange): Promise<JcsJsonValue[]>;
  digest(document: PmNode): Promise<DocumentDigest>;
};

/** The promise made once for `key`; its failure is kept for the build that asks, never reported unhandled. */
function once<K extends object, V>(made: WeakMap<K, Promise<V>>, key: K, make: () => Promise<V>): Promise<V> {
  let owed = made.get(key);
  if (owed === undefined) {
    owed = make();
    owed.catch(() => undefined);
    made.set(key, owed);
  }
  return owed;
}

/**
 * Collects changes into events and builds segments from the closed ones.
 * Not safe to call `takeSegment` twice at once; the caller serialises it.
 *
 * PERF-11B: the steps of every recorded change (`changeSteps`) are made in idle callbacks while the author
 * writes, and the steps of a change and the digest (canonical form and hash) of a document are made once per
 * recorder. Both are pure functions of an immutable change or node, so a build reads the same bytes it would
 * make; a failure made early is the same failure, thrown where the build would have thrown it.
 */
export class EvidenceRecorder {
  private closed: RawEvent[] = [];
  /** A boundary belongs to its event, so consuming or discarding a prefix never moves it onto another edit. */
  private readonly segmentEnds = new WeakSet<RawEvent>();
  private open: RawEvent | null = null;
  private last: Pick<CapturedChange, "at" | "after"> | null = null;
  private failure: CaptureFailure | null = null;
  private seen = 0;
  private readonly madeSteps = new WeakMap<CapturedChange, Promise<JcsJsonValue[]>>();
  private readonly madeDigests = new WeakMap<PmNode, Promise<DocumentDigest>>();
  /** Recorded changes whose steps the idle work has not made yet, oldest first. */
  private unprepared: CapturedChange[] = [];
  private idleAsked = false;
  private readonly work: BuildWork = {
    steps: (change) => once(this.madeSteps, change, () => changeSteps(change, this.version)),
    digest: (document) => once(this.madeDigests, document, () => documentDigest(document, this.version, this.pause, this.compute)),
  };

  /** `pause` runs between the steps of a build (PERF-2); it never changes a byte. */
  constructor(
    private readonly quietMs = EVENT_QUIET_MS,
    private readonly version: CaptureVersion = 1,
    private readonly pause: MainThreadPause = noPause,
    /** PERF-6: where the projection and the hashes run; the bytes are the same on either side. */
    private readonly compute: EvidenceCompute = computeInThread(replayerFor(undefined), pause),
    /** PERF-11B: where the steps of recorded changes are made ahead of a build; null makes them in the build. */
    private readonly idle: IdleScheduler | null = browserIdle(),
  ) {}

  /** Asks for one idle period if changes wait for their steps and none is asked for yet. */
  private askIdle(): void {
    if (this.idleAsked || this.idle === null || this.unprepared.length === 0) return;
    this.idleAsked = true;
    this.idle((deadline) => this.prepare(deadline), IDLE_TIMEOUT_MS);
  }

  /** Starts the steps of waiting changes while the idle period lasts, at least one per period. */
  private prepare(deadline: IdleDeadlineLike): void {
    this.idleAsked = false;
    let started = 0;
    while (this.failure === null && this.unprepared.length > 0 && (started === 0 || deadline.timeRemaining() > IDLE_WORK_MIN_MS)) {
      const change = this.unprepared.shift()!;
      if (this.madeSteps.has(change)) continue;
      void this.work.steps(change);
      started += 1;
    }
    if (this.failure !== null) this.unprepared = [];
    this.askIdle();
  }

  /**
   * False once a gap was seen or an event could not be built: nothing after
   * it can be chained, so `record` throws that failure again, and so does
   * `takeSegment` once it has given the events closed before it.
   */
  get intact(): boolean {
    return this.failure === null;
  }

  /**
   * Stops at a failure: the first `keep` closed events, all closed before
   * it, stay for `takeSegment`; the event it arose in and every later one go.
   */
  private stop(code: CaptureFailure, keep: number): void {
    this.failure ??= code;
    this.closed = this.closed.slice(0, keep);
    this.open = null;
    // The events kept still build; their steps are made then, never for a change that went.
    this.unprepared = [];
  }

  /**
   * Records one change; a change that leaves the document as it was is
   * ignored. Its time never goes back: a clock that does is held at the last
   * time (F-104 t. 2).
   */
  record(change: CapturedChange): void {
    if (this.failure !== null) throw new CaptureError(this.failure);
    this.seen += 1;
    if (change.steps.length === 0) return;
    if (change.docs.length !== change.steps.length || (this.last !== null && change.docs[0] !== this.last.after)) {
      // The open event may be the one the gap arose in: it goes too.
      this.stop("gap", this.closed.length);
      throw new CaptureError("gap");
    }
    const at = this.last === null ? change.at : Math.max(change.at, this.last.at);
    // Older document formats keep the underlying change, without a v4 binding.
    const { aiTransfer, studioImport, ...unbound } = change;
    const kept: CapturedChange = this.version < 4 && (aiTransfer || studioImport) ? unbound : change;
    const timed = at === kept.at ? kept : { ...kept, at };
    this.last = timed;
    // The change left the document as it was: nothing to write. Its steps
    // could replay only as steps that change nothing, or as a pair that
    // undoes itself (`setParagraph` on a paragraph gives a block without an
    // id, then its id back), which the replayer refuses. It does not keep the
    // open event open either: the quiet time counts from the last change
    // that wrote something.
    if (change.docs[0]!.eq(change.after)) return;
    if (
      this.open &&
      (this.open.source !== change.source ||
        // One transfer record binds to one event, and that event holds nothing else.
        this.open.aiTransfer !== undefined ||
        timed.aiTransfer !== undefined ||
        this.open.studioImport !== undefined ||
        this.open.paste !== undefined ||
        timed.paste !== undefined ||
        timed.studioImport !== undefined ||
        // Its steps name sources that only move: kept apart from a removal made before it (`sourceMoveRun`).
        movesSources(timed) ||
        at - lastAt(this.open) > this.quietMs ||
        at - firstAt(this.open) >= MAX_SEGMENT_SPAN_MS)
    ) {
      this.close();
    }
    if (this.open) {
      this.open.changes.push(timed);
      this.open.until = this.seen;
    } else this.open = {
      source: change.source, changes: [timed], until: this.seen,
      ...(timed.aiTransfer && { aiTransfer: timed.aiTransfer }),
      ...(timed.studioImport && { studioImport: timed.studioImport }),
      ...(timed.paste && { paste: timed.paste }),
    };
    if (this.idle !== null) {
      this.unprepared.push(timed);
      this.askIdle();
    }
  }

  /** Closes the open event, e.g. when the drain is about to send. */
  close(): void {
    if (this.open) this.closed.push(this.open);
    this.open = null;
  }

  /** Keep all changes recorded so far apart from later edits, even if their first local save is delayed or fails. */
  sealSegment(): void {
    this.close();
    const last = this.closed.at(-1);
    if (last) this.segmentEnds.add(last);
  }

  /**
   * Another writer's change (simultaneous writing): nothing of it is recorded, and what this writer does next starts
   * from its document. Typing before and after it is never one event or segment.
   */
  continueAfter(before: PmNode, after: PmNode): void {
    if (this.failure !== null) throw new CaptureError(this.failure);
    // Nothing recorded yet: the first change may start on any document.
    if (this.last === null) return;
    if (before !== this.last.after) {
      this.stop("gap", this.closed.length);
      throw new CaptureError("gap");
    }
    this.sealSegment();
    this.last = { at: this.last.at, after };
  }

  /** Closed events not yet in a segment. */
  get pendingEvents(): number {
    return this.closed.length;
  }

  /**
   * The next segment from the oldest closed events, or null if none is closed.
   * It holds as many events as fit the event limit, the 30 s span from its
   * first change to its last and D-96; the rest stay for the next call.
   * Events leave the recorder once a segment was built from them. When the
   * recorder stops (a gap, or an event that cannot be built or is over D-96
   * alone), the events closed before the failure still come out, in one or
   * more segments, and only then does this throw it; the event the failure
   * arose in and every later one never do (F-104 t. 1).
   */
  async takeSegment(context: SegmentContext): Promise<BuiltSegment | null> {
    if (this.closed.length === 0) {
      if (this.failure !== null) throw new CaptureError(this.failure);
      return null;
    }
    const startedAt = firstAt(this.closed[0]!);
    // `record` keeps every event under 30 s, so the first one always fits.
    let count = 1;
    while (
      count < this.closed.length &&
      !this.segmentEnds.has(this.closed[count - 1]!) &&
      count < MAX_SEGMENT_EVENTS &&
      lastAt(this.closed[count]!) - startedAt < MAX_SEGMENT_SPAN_MS
    ) {
      count += 1;
    }
    for (;;) {
      let built: BuiltSegment;
      try {
        built = await buildSegment(this.closed.slice(0, count), context, this.version, this.pause, this.work);
      } catch (error) {
        const failed = error instanceof EventFailure ? error : new EventFailure(0, "unsupported_step");
        this.stop(failed.code, failed.index);
        if (failed.index === 0) throw new CaptureError(this.failure!);
        count = failed.index;
        continue;
      }
      if (!exceedsEvidenceSegmentLimit(built.bytes.byteLength)) {
        this.closed.splice(0, count);
        return built;
      }
      if (count === 1) {
        this.stop("too_large", 0);
        throw new CaptureError(this.failure!);
      }
      count = Math.ceil(count / 2);
    }
  }
}

/** The failure of the event at `index` of a segment being built. */
class EventFailure extends Error {
  constructor(readonly index: number, readonly code: CaptureFailure) {
    super(`evidence capture: event ${index}: ${code}`);
  }
}

/**
 * The text of an event as the v4 contract names it ("Tekst događaja"): every
 * inserted slice of the steps the segment carries, in step order, blocks joined
 * by a line break, nothing normalised. Read from the written steps, not the
 * editor's: `writtenSteps` rewrites some pastes, and the server has only these.
 */
function eventText(schema: Schema, steps: readonly unknown[]): string {
  // Marks carry no text, and their written form is not the editor's.
  const unmarked = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(unmarked);
    if (typeof value !== "object" || value === null) return value;
    return Object.fromEntries(Object.entries(value).filter(([key]) => key !== "marks").map(([key, item]) => [key, unmarked(item)]));
  };
  let text = "";
  for (const step of steps as readonly { slice?: unknown }[]) {
    if (step.slice === undefined) continue;
    const { content } = Slice.fromJSON(schema, mapStepAtoms(schema, unmarked(step.slice), true));
    text += content.textBetween(0, content.size, "\n");
  }
  return text;
}

/** The source keys of a `paste` event; a Ductura claim about no text says nothing and is left out. */
async function pasteFields(paste: PasteClaim, schema: Schema, steps: readonly unknown[]) {
  if (paste.kind === "external") return { pasteExternal: paste.external };
  const text = eventText(schema, steps);
  if (text === "") return {};
  return { pasteOrigin: { kind: "ductura-document" as const, refId: paste.refId, textSha256: await sha256WebCrypto(text) } };
}

async function buildSegment(raw: readonly RawEvent[], context: SegmentContext, version: CaptureVersion, pause: MainThreadPause, work: BuildWork,
): Promise<BuiltSegment> {
  const format = version === 1 ? EDIT_STEP_FORMAT_V1 : academicStepFormat[version];
  const startedMs = Math.floor(raw[0]!.changes[0]!.at / MINUTE_MS) * MINUTE_MS;
  const lastEvent = raw[raw.length - 1]!;
  const events: EvidenceEventV4[] = [];
  const timing: SegmentTiming["events"] = [];
  let initial: string | null = null;
  let previousAfter: { canonical: string; sha256: string } | null = null;
  for (const [index, event] of raw.entries()) {
    try {
      const sequence = context.sequenceFrom + index;
      const steps: JcsJsonValue[] = [];
      const offsets: number[] = [];
      for (const change of event.changes) {
        // A change holds its own documents and ProseMirror nodes never change:
        // typing during a pause touches nothing built here.
        await pause();
        for (const json of await work.steps(change)) {
          steps.push(json);
          offsets.push(change.at - startedMs);
        }
      }
      const parsed = parseEditSteps(format, steps);
      if (!parsed.ok) throw new CaptureError(parsed.code === "too_large" ? "too_large" : "unsupported_step");
      // The first document of a segment is the last of the one before: its digest was made for that segment.
      const before = previousAfter ?? (await work.digest(event.changes[0]!.docs[0]!));
      const after = await work.digest(event.changes[event.changes.length - 1]!.after);
      initial ??= before.sha256;
      const base = {
        sequence,
        steps: parsed.steps as unknown as EvidenceEventV3["steps"],
        beforeDocumentHash: before.sha256,
        afterDocumentHash: after.sha256,
      };
      if (event.studioImport) {
        if (event.aiTransfer) throw new CaptureError("unsupported_step");
        const { importId, importManifestSha256 } = event.studioImport;
        events.push({ ...base, source: "import", importId, importManifestSha256 });
      } else if (event.aiTransfer) {
        const { aiTransferId, aiTransferSha256 } = event.aiTransfer;
        events.push({ ...base, source: "ai-transfer", aiTransferId, aiTransferSha256 });
      } else if (event.source === "paste" && event.paste) {
        events.push({ ...base, source: "paste", ...(await pasteFields(event.paste, event.changes[0]!.docs[0]!.type.schema, parsed.steps)) });
      } else {
        events.push({ ...base, source: event.source });
      }
      timing.push({ sequence, stepOffsetsMs: offsets });
      previousAfter = after;
    } catch (error) {
      // Any failure of the event, a hash of half a surrogate pair included
      // (qa494h MANJE 1), is the failure of that event, never of the ones before.
      throw new EventFailure(index, error instanceof CaptureError ? error.code : "unsupported_step");
    }
  }
  // v3 only when an event is citation-form, so every other segment keeps its
  // v2 bytes (contract #896, P1); the canonical form below checks the pair.
  const segment = {
    evidenceSchema: evidenceSchemaForEvents(events),
    canonicalization: EVIDENCE_CANONICALIZATION_V2,
    hashAlgorithm: EVIDENCE_HASH_ALGORITHM_V2,
    documentId: context.documentId,
    sessionId: context.sessionId,
    segmentId: context.segmentId,
    sequenceFrom: context.sequenceFrom,
    sequenceTo: context.sequenceFrom + raw.length - 1,
    observedStartedAt: minute(raw[0]!.changes[0]!.at),
    observedEndedAt: minute(lastEvent.changes[lastEvent.changes.length - 1]!.at),
    initialDocumentHash: initial!,
    finalDocumentHash: previousAfter!.sha256,
    predecessorSegmentHash: context.predecessorSegmentHash,
    events,
    captureContext: { editorModel: "prosemirror", transactionFormat: format },
    evidenceProfileId: context.evidenceProfileId,
  } as EvidenceSegment;
  let canonical: string;
  try {
    canonical = canonicalEvidenceSegment(segment, format);
  } catch {
    throw new CaptureError("unsupported_step");
  }
  const sha256 = await sha256WebCrypto(canonical);
  return {
    segment,
    bytes: encoder.encode(canonical),
    sha256,
    document: encoder.encode(previousAfter!.canonical),
    timing: { segmentHash: sha256, sequenceFrom: context.sequenceFrom, events: timing },
    eventCount: raw.length,
    changeCount: lastEvent.until,
  };
}
