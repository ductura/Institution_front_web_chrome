// IP-4 (ductura/.github, docs/plan/reprodukcija-i-editor/ISTODOBNO-PISANJE.md): this writer's changes the server has not
// confirmed, on a sheet several people write. A segment is made only when it is about to be sent, on the last confirmed
// document, so what others saved meanwhile needs no new form of the record.
// Nothing in the app uses this yet. Until IP-5 keeps the frozen shipment in the journal, it does not outlive the tab.
import type { Editor } from "@tiptap/core";
import type { Node as PmNode, ResolvedPos } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import { AttrStep, ReplaceStep, type Step, type StepMap } from "@tiptap/pm/transform";
import { sendableSteps } from "prosemirror-collab";

import { verifyCanonicalEvidencePayloadV2 } from "../document/forensics/evidence-chain-v2";
import type { JcsJsonValue } from "../document/forensics/jcs";
import { academicStepFormat, unmarkInlineAtoms } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { CaptureError, EvidenceRecorder, type BuiltSegment, type CapturedChange, type SegmentContext, type SegmentTiming } from "./capture";
import { computeInThread, replayerFor, type EvidenceCompute } from "./evidence-compute";
import { foreignPart } from "./foreign-change";
import { confirmOwnSteps, putOwnStepsBack, readForeignSteps, receiveForeignSteps, takeBackOwnSteps } from "./foreign-steps";
import { nodeIdFixesOf } from "./identity";
import { tiptapToCanonicalV4, tiptapToCanonicalV5 } from "./interop-v4";
import { noPause, type MainThreadPause } from "./main-thread-pause";
import { goneText } from "./returned-text";
import type { ChangeOrigin } from "./source";
import { RepairRuns } from "./storable-input";
import { stepsOf, storedStep } from "./stored-change";
import { wordsOfStored, type StoredChange } from "./stored-words";

/**
 * Everything one send carries, frozen: until the server answers, exactly this is sent again. Plain values and bytes only,
 * so it can be stored. The links to an assistant's text and to an import are inside the segment.
 */
export type Shipment = {
  readonly clientTransactionId: string;
  readonly baseRevision: number;
  readonly segmentId: string;
  readonly segmentHash: string;
  readonly segment: Uint8Array;
  readonly document: Uint8Array;
  readonly timing: SegmentTiming;
  readonly sequenceTo: number;
  /** How many of this writer's oldest unconfirmed steps it confirms; steps that changed nothing count too. */
  readonly steps: number;
};

/** Text of this writer that did not reach the work and is no longer on the sheet. */
export type ReturnedText = {
  readonly text: string;
  readonly origin: ChangeOrigin;
  /** Where it stood, as a place in the sheet right after it went. Null: it could not be read back from the journal. */
  readonly pos: number | null;
};

/** Everything a closed tab would take along, but the document of `revision` itself: plain values and bytes, for the journal. */
export type KeptChanges = {
  readonly changes: readonly StoredChange[];
  readonly frozen: Shipment | null;
  readonly returned: readonly ReturnedText[];
  readonly refused: string | null;
  readonly stale: boolean;
  readonly part: number;
};

type Noted = ChangeOrigin & { readonly part: number; readonly whole: string | null };
type Pending = { readonly noted: Noted; readonly steps: Step[] };
type Moving = CapturedChange & { readonly noted: Noted };
type Head = Pick<SegmentContext, "predecessorSegmentHash" | "sequenceFrom">;

/** Answers after which the same changes go in a new segment, once the others' are in. Nothing of this shipment is stored. */
const REBUILD: ReadonlySet<string> = new Set(["stale_base", "chain_conflict", "not_continuous"]);
/** The server refused the base, and holds nothing after it. */
const NO_NEWER = "chain_refused";
/** Answers that say nothing about the shipment itself: it stays frozen and goes again under the same key. */
const AGAIN: ReadonlySet<string> = new Set(["transport_error", "rate_limited", "pending_signature", "unverified_receipt", "unauthenticated"]);

/**
 * What a step brings, wherever it now stands: an import must arrive with exactly this. Two steps of the editor's own have
 * no written form (the blocks' ids, the repaired text). "" for any other such step: it can never be shown to be whole.
 */
const brought = (steps: readonly Step[]): string => {
  try {
    return JSON.stringify(steps.map((step) => {
      const ids = nodeIdFixesOf(step);
      if (ids) return ids.map(({ id }) => id);
      if (step instanceof RepairRuns) return step.repairs.map(({ text, marks }) => [text, marks.map((mark) => mark.toJSON() as unknown)]);
      const { slice, attr, value } = step.toJSON() as Record<string, unknown>;
      return [slice, attr, value];
    }));
  } catch {
    return "";
  }
};
const isWhole = ({ noted, steps }: { noted: { whole: string | null }; steps: readonly Step[] }) =>
  noted.whole === null || (noted.whole !== "" && brought(steps) === noted.whole);

/** Whether a place stands between the two halves of one letter, where the format allows none. */
const splitsLetter = ({ nodeBefore, nodeAfter }: ResolvedPos) => /[\ud800-\udbff]$/.test(nodeBefore?.text ?? "") && /^[\udc00-\udfff]/.test(nodeAfter?.text ?? "");
/** A letter cut in half was changed whole; the difference of two documents never begins or ends inside one. */
const wholeLetters = (doc: PmNode, from: number, to: number) => ({ from: from - Number(splitsLetter(doc.resolve(from))), to: to + Number(splitsLetter(doc.resolve(to))) });
/** Whole letters put in or taken out inside one paragraph: the format has no rule they could break once they are written. */
const isTyping = ({ steps, docs }: CapturedChange) => steps.every((step, i) => {
  if (!(step instanceof ReplaceStep) || step.slice.openStart + step.slice.openEnd > 0) return false;
  const $from = docs[i]!.resolve(step.from);
  const $to = docs[i]!.resolve(step.to);
  let text = $from.parent.isTextblock && $from.sameParent($to) && !splitsLetter($from) && !splitsLetter($to);
  step.slice.content.forEach((node) => { text &&= node.isText; });
  return text;
});

type Range = { from: number; to: number };

/**
 * The change as one replacement of the range that differs, for one whose own steps have no written form. Null when the
 * range holds anything these steps did not replace themselves: it may be another's text, and would be written as this writer's.
 */
function asOneReplacement(change: Moving): Moving | null {
  const before = change.docs[0]!;
  const from = before.content.findDiffStart(change.after.content);
  const end = before.content.findDiffEnd(change.after.content);
  if (from === null || end === null) return null;
  const overlap = Math.max(0, from - Math.min(end.a, end.b));
  const [to, toAfter] = [end.a + overlap, end.b + overlap];
  const touched: Range[] = [];
  /** The steps so far, undone, the latest first: from the document a step is made on back to `before`. */
  const undone: StepMap[] = [];
  const back = (pos: number, side: 1 | -1) => undone.reduce((at, map) => map.map(at, side), pos);
  for (const step of change.steps) {
    const map = step.getMap();
    const replaced = (start: number, stop: number) => { touched.push(wholeLetters(before, back(start, 1), back(stop, -1))); };
    // A new attribute replaces the block's opening; an atom (a table, an image) is all of it.
    if (step instanceof AttrStep) replaced(step.pos, step.pos + 1);
    map.forEach(replaced);
    undone.unshift(map.invert());
  }
  let covered = from;
  for (const range of touched.sort((a, b) => a.from - b.from)) if (range.from <= covered) covered = Math.max(covered, range.to);
  if (covered < to) return null;
  return { ...change, steps: [new ReplaceStep(from, to, change.after.slice(from, toAfter))], docs: [before] };
}

export class UnsentChanges {
  private readonly noted = new WeakMap<Transaction, Noted>();
  private confirmed: PmNode;
  private frozen: { readonly shipment: Shipment; readonly after: PmNode } | null = null;
  private returned: ReturnedText[] = [];
  private lastAt = 0;
  private part = 0;
  /** A segment is being made or others' are being read: neither may start on what the other is about to change. */
  private busy = false;
  private stale = false;
  private refusal: string | null = null;
  private moves = 0;

  /** `editor` runs with `simultaneousPlugins` and holds exactly the document of `revision`. */
  constructor(
    private readonly editor: Editor,
    private readonly version: 4 | 5,
    private revision: number,
    private head: Head,
    private readonly context: Pick<SegmentContext, "documentId" | "sessionId" | "evidenceProfileId">,
    private readonly newSegmentId: () => string,
    private readonly pause: MainThreadPause = noPause,
    private readonly compute?: EvidenceCompute,
  ) {
    this.confirmed = unmarkInlineAtoms(editor.state.doc);
  }

  /**
   * Names where a change of this writer came from (`changeOrigin`): the transaction and those appended to it. Its time
   * never goes back, and that is decided here, once: a segment made again later keeps the minute of every change.
   */
  note(transactions: readonly Transaction[], origin: ChangeOrigin): void {
    this.lastAt = Math.max(origin.at, this.lastAt);
    const whole = origin.studioImport ? brought(transactions.flatMap((tr) => tr.steps)) : null;
    const noted = { ...origin, at: this.lastAt, part: this.part, whole };
    for (const tr of transactions) this.noted.set(tr, noted);
  }

  /** What is typed from now on never shares a segment with what came before (a restored version, an isolated edit). */
  seal(): void {
    this.part += 1;
  }

  get waiting(): boolean {
    return sendableSteps(this.editor.state) !== null;
  }

  /** The answer after which the frozen shipment can neither be stored nor made again: the text stays, sending stops. */
  get refused(): string | null {
    return this.refusal;
  }

  /** `frozen`: a shipment waits for its answer. `stale`: it was refused for its base, and the others' changes come first. */
  get sending(): "nothing" | "frozen" | "stale" {
    if (this.stale) return "stale";
    return this.frozen ? "frozen" : "nothing";
  }

  /** Text that left the sheet without reaching the work, each piece once. */
  takeReturned(): ReturnedText[] {
    return this.returned.splice(0);
  }

  /** Grows when the changes that wait are no longer the same ones with more after them: what is kept of them is kept anew. */
  get moved(): number {
    return this.moves;
  }

  /** What the waiting changes stand on: the last document known to be in the work. */
  get base(): { readonly revision: number; readonly head: Head; readonly document: PmNode } {
    return { revision: this.revision, head: this.head, document: this.confirmed };
  }

  /** The changes that wait, from the change `from` on, and what goes with them. Those before `from` are kept already. */
  kept(from = 0): KeptChanges {
    let made: Moving[] | null = null;
    const changes = this.pending().slice(from).map(({ noted, steps }, i): StoredChange => ({
      origin: originOf(noted), part: noted.part, whole: noted.whole,
      steps: steps.map((step, at) => storedStep(step, () => (made ??= this.changes())[from + i]!.docs[at]!)),
    }));
    return { changes, frozen: this.frozen?.shipment ?? null, returned: [...this.returned], refused: this.refusal, stale: this.stale, part: this.part };
  }

  /**
   * Puts back what another tab kept, on a sheet opened with the document of `revision`. Changes from the first that
   * cannot be read or does not fit on are not put back: their words are returned. When that one is in the shipment,
   * nobody can tell which of the sheet's text the shipment holds, so everything is returned and nothing is sent again.
   */
  restore(kept: KeptChanges): void {
    const read = kept.changes.map((change) => stepsOf(this.editor.schema, change));
    const readable = read.slice(0, [...read, null].indexOf(null)) as Step[][];
    const origins = readable.map(() => this.editor.state.tr);
    kept.changes.slice(0, readable.length).forEach(({ origin, part, whole }, i) => { this.noted.set(origins[i]!, { ...origin, part, whole }); });
    const fit = putOwnStepsBack(this.editor, readable, origins);
    if (fit < kept.changes.length) this.moves += 1;
    this.returned.push(...kept.returned);
    this.part = kept.part;
    this.lastAt = kept.changes.at(-1)?.origin.at ?? 0;
    const { frozen } = kept;
    const changes = this.changes();
    let sent = 0;
    for (let steps = 0; frozen && steps < frozen.steps && sent < fit; sent++) steps += changes[sent]!.steps.length;
    if (frozen && countSteps(changes.slice(0, sent)) === frozen.steps) {
      this.frozen = { shipment: frozen, after: unmarkInlineAtoms(changes[sent - 1]!.after) };
      this.refusal = kept.refused;
      this.stale = kept.stale;
    } else if (frozen && fit > 0) this.returning(() => takeBackOwnSteps(this.editor, countSteps(changes)));
    for (const change of kept.changes.slice(fit)) {
      const text = wordsOfStored(change);
      const last = this.returned.at(-1);
      if (last?.pos === null && !change.origin.alone && !last.origin.alone && last.origin.source === change.origin.source) this.returned.splice(-1, 1, { ...last, text: last.text + text });
      else if (text !== "") this.returned.push({ text, origin: change.origin, pos: null });
    }
  }

  /**
   * Gives up a shipment the server refused for good: its changes leave the sheet, their text is returned, and sending
   * and receiving go on. False: the sheet holds changes back for now, and nothing happened.
   */
  release(): boolean {
    if (this.refusal === null || !this.frozen) return true;
    if (!this.returning(() => takeBackOwnSteps(this.editor, this.frozen!.shipment.steps))) return false;
    this.frozen = null;
    this.refusal = null;
    this.stale = false;
    return true;
  }

  /** This writer's unconfirmed changes, each with all its steps still on the sheet. */
  private pending(): Pending[] {
    const own = sendableSteps(this.editor.state);
    const out: Pending[] = [];
    own?.steps.forEach((step, i) => {
      const noted = this.noted.get(own.origins[i]!);
      if (!noted) throw new Error("A change of this writer has no origin");
      const last = out.at(-1);
      if (last?.noted === noted) last.steps.push(step);
      else out.push({ noted, steps: [step] });
    });
    return out;
  }

  private changes(): Moving[] {
    let doc = this.confirmed;
    return this.pending().map(({ noted, steps }) => {
      const docs = steps.map((step) => {
        const before = doc;
        doc = step.apply(doc).doc!;
        return before;
      });
      const { part: _part, whole: _whole, alone: _alone, ...origin } = noted;
      return { steps, docs, after: doc, noted, ...origin };
    });
  }

  /**
   * The shipment to send now. The frozen one until it is answered, byte for byte. Null: nothing waits, the others'
   * changes are still to come after a stale base, the sheet holds changes back, or sending has stopped (`refused`).
   */
  async next(): Promise<Shipment | null> {
    if (this.refusal !== null || this.stale || this.busy) return null;
    if (this.frozen) return this.frozen.shipment;
    this.busy = true;
    try {
      for (;;) {
        const made = await this.build();
        if (made !== "again") return made;
      }
    } finally {
      this.busy = false;
    }
  }

  private async build(): Promise<Shipment | "again" | null> {
    const changes = this.changes();
    if (changes.length === 0) return null;
    // An import goes in exactly as it was made or not at all: the server compares it with its receipt.
    const broken = changes.findIndex((change) => !isWhole(change));
    if (broken === 0) return this.takeBack(changes[0]!) ? "again" : null;
    const whole = broken < 0 ? changes : changes.slice(0, broken);
    let count = whole.length;
    let built = await this.segment(whole, this.compute);
    // One of them cannot go: half as many each time, on this thread, down to the oldest by itself. Neither a later
    // change nor a fault of the worker takes a change's text.
    for (let last = false; built === null && !last; last = count === 1) {
      count = Math.max(1, count >> 1);
      built = await this.segment(whole.slice(0, count));
    }
    built ??= await this.rewritten(whole[0]!);
    if (built === null) return this.takeBack(whole[0]!) ? "again" : null;
    if (built === "nothing") {
      confirmOwnSteps(this.editor, countSteps(whole.slice(0, count)));
      this.moves += 1;
      return "again";
    }
    const sent = whole.slice(0, built.changeCount);
    const { segment, sha256, bytes, document, timing } = built;
    const shipment: Shipment = Object.freeze({
      clientTransactionId: `seg-${sha256}`, baseRevision: this.revision, segmentId: segment.segmentId, segmentHash: sha256,
      segment: bytes, document, timing, sequenceTo: segment.sequenceTo, steps: countSteps(sent),
    });
    this.frozen = { shipment, after: unmarkInlineAtoms(sent.at(-1)!.after) };
    return shipment;
  }

  /** The change in the one form left when its own steps cannot be written. An import is never rewritten: it goes as it was made. */
  private async rewritten(change: Moving): Promise<BuiltSegment | "nothing" | null> {
    const one = change.noted.whole === null ? asOneReplacement(change) : null;
    return one && this.segment([one]);
  }

  /** A segment from the start of `changes`; "nothing" when none of them changes the document; null when the first event cannot be written. */
  private async segment(changes: readonly Moving[], compute?: EvidenceCompute): Promise<BuiltSegment | "nothing" | null> {
    // A recorder stops at its first failure, so every build has its own.
    const recorder = new EvidenceRecorder(undefined, this.version, this.pause, compute, null);
    changes.forEach((change, i) => {
      if (i > 0 && change.noted.part !== changes[i - 1]!.noted.part) recorder.sealSegment();
      if (change.noted.alone) recorder.close();
      recorder.record(change);
      if (change.noted.alone) recorder.close();
    });
    recorder.close();
    try {
      const built = await recorder.takeSegment({ ...this.context, ...this.head, segmentId: this.newSegmentId() });
      if (built === null) return "nothing";
      return changes.slice(0, built.changeCount).every(isTyping) || (await this.replays(built, compute)) ? built : null;
    } catch (error) {
      if (error instanceof CaptureError) return null;
      throw error;
    }
  }

  /**
   * The server replays a segment before it stores it, and refuses for good one whose steps break the format's rules: what
   * the editor can do by itself, moved over another's change, may be such a step. So the same replay runs here first.
   */
  private async replays({ segment }: BuiltSegment, compute: EvidenceCompute = computeInThread(replayerFor(this.version), this.pause)): Promise<boolean> {
    const base = (this.version === 5 ? tiptapToCanonicalV5 : tiptapToCanonicalV4)(this.confirmed.toJSON());
    return base.ok && (await compute.replay(base.doc as unknown as JcsJsonValue, segment)) === segment.finalDocumentHash;
  }

  /** Takes the oldest change off the sheet; its text, and that of later changes that stood on it, is returned. */
  private takeBack(change: Moving): boolean {
    return this.returning(() => takeBackOwnSteps(this.editor, change.steps.length));
  }

  /** The server's answer to the shipment sent under `clientTransactionId`; an answer to any other key says nothing about this one. */
  answered(clientTransactionId: string, answer: { status: "accepted"; revision: number } | { status: string }): void {
    if (this.frozen?.shipment.clientTransactionId !== clientTransactionId) return;
    const { status } = answer;
    if (status === "accepted" && "revision" in answer) {
      if (answer.revision !== this.revision + 1) throw new Error("The shipment was stored on another base");
      this.settle();
    } else if (REBUILD.has(status)) this.stale = true;
    else if (!AGAIN.has(status)) this.refusal = status;
  }

  /** The frozen shipment is in the work. */
  private settle(): void {
    const { shipment, after: doc } = this.frozen!;
    confirmOwnSteps(this.editor, shipment.steps);
    this.moves += 1;
    this.frozen = null;
    this.refusal = null;
    this.advance(doc, 1, { predecessorSegmentHash: shipment.segmentHash, sequenceFrom: shipment.sequenceTo + 1 });
  }

  private advance(doc: PmNode, segments: number, head: Head): void {
    this.confirmed = doc;
    this.revision += segments;
    this.head = head;
    this.stale = false;
  }

  /**
   * Segments the server holds after the last confirmed one, oldest first. This writer's own, whose answer was lost, is
   * known by its id and its hash and only confirmed; it can stand only right after the base it was made on, or the chain
   * breaks. `waiting`: ask again later, with the same segments, after the frozen shipment is answered or the sheet takes
   * changes again. `refused`: they do not continue the confirmed document.
   * After an answer that the base is stale, `stored` is what the server held after that answer.
   */
  async receive(stored: readonly { revision: number; segment: Uint8Array }[]): Promise<"received" | "waiting" | "refused"> {
    const format = academicStepFormat[this.version];
    const read = await Promise.all(stored.map(async ({ revision, segment }) => ({ revision, ...(await verifyCanonicalEvidencePayloadV2(segment, format)) })));
    if (this.busy) return "waiting";
    const news = read.filter(({ revision }) => revision > this.revision);
    let { predecessorSegmentHash, sequenceFrom } = this.head;
    const events: { steps: unknown }[] = [];
    let own = false;
    for (const [i, item] of news.entries()) {
      if (!item.ok || item.revision !== this.revision + 1 + i || item.segment.predecessorSegmentHash !== predecessorSegmentHash || item.segment.sequenceFrom !== sequenceFrom) return "refused";
      predecessorSegmentHash = item.sha256;
      sequenceFrom = item.segment.sequenceTo + 1;
      if (item.sha256 === this.frozen?.shipment.segmentHash && item.segment.segmentId === this.frozen.shipment.segmentId) {
        own = true;
      } else events.push(...item.segment.events);
    }
    if (own) this.settle();
    if (events.length === 0) {
      // Refused for its base, and there is nothing newer: named, or the sheet would wait for ever without a word.
      if (this.stale) this.refusal = NO_NEWER;
      return "received";
    }
    if (this.refusal === NO_NEWER) this.refusal = null;
    // The base was stale and the shipment is not among what came: it was never stored, and its changes go in a new one.
    if (this.stale) this.frozen = null;
    if (this.frozen) return "waiting";
    const foreign = readForeignSteps(this.confirmed, this.version, events);
    if (!foreign.ok) return "refused";
    // Reading them and moving this writer's own over them are two tasks, so a key gets through between.
    this.busy = true;
    try {
      await this.pause();
    } finally {
      this.busy = false;
    }
    const result = this.returning(() => receiveForeignSteps(this.editor, foreign.steps));
    if (result === "received") this.advance(foreign.doc, news.length - (own ? 1 : 0), { predecessorSegmentHash, sequenceFrom });
    return result;
  }

  /** Runs a change that may take text of this writer off the sheet, and keeps that text. */
  private returning<T extends boolean | "received" | "waiting" | "refused">(move: () => T): T {
    const own = sendableSteps(this.editor.state);
    let made: Transaction | null = null;
    const seen = ({ transaction }: { transaction: Transaction }) => { made = transaction; };
    this.editor.on("transaction", seen);
    let moved: T;
    try {
      moved = move();
    } finally {
      this.editor.off("transaction", seen);
    }
    if (moved === true || moved === "received") this.moves += 1;
    if ((moved === true || moved === "received") && own && made && foreignPart(made)) this.keepText(made, own.steps, own.origins as Transaction[]);
    return moved;
  }

  private keepText(made: Transaction, steps: readonly Step[], origins: readonly Transaction[]): void {
    const noted = origins.map((tr) => this.noted.get(tr)!);
    let open: { text: string; noted: Noted; to: number; pos: number } | null = null;
    const close = () => {
      if (open !== null && open.text.trim() !== "") this.returned.push({ text: open.text, origin: originOf(open.noted), pos: open.pos });
    };
    for (const { step, from, to, text, value } of goneText(made, steps, noted)) {
      // Letters typed one after another are one piece of text, as they were on the sheet.
      if (open !== null && open.to === from && !value && sameSource(open.noted, noted[step]!)) {
        open.text += text;
        open.to = to;
        continue;
      }
      close();
      open = { text, noted: noted[step]!, to, pos: made.mapping.map(from) };
    }
    close();
  }
}

const countSteps = (changes: readonly { steps: readonly Step[] }[]) => changes.reduce((sum, { steps }) => sum + steps.length, 0);
const originOf = ({ part: _part, whole: _whole, ...origin }: Noted): ChangeOrigin => origin;
const sameSource = (a: Noted, b: Noted) => a === b || (!a.alone && !b.alone && a.source === b.source);
