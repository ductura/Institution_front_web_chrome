/**
 * IP-5b (ductura/.github, docs/plan/reprodukcija-i-editor/ISTODOBNO-PISANJE.md): the saving of a work several people write
 * at once, with the states and the surface of `EvidenceSession`, which stays as it is for every other work. Nothing opens
 * this session yet; the switch comes with IP-8.
 *
 * - Every change is a row in the journal before the state says it is on the device, a shipment is kept before it leaves, and
 *   the others' changes are taken over a kept base (`UnsentKeeper`).
 * - What an answer, a receipt or the server's wait means is decided by the drain runner alone (`UnsentDrain`).
 * - What only today's session may solve (rows of the old kind, a conflict, a stop) it leaves untouched: `load` says `single`.
 */
import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";

import type { OpenedWork, OpenOutcome } from "@/client/evidence-ingest";
import type { VersionedDocument } from "@/domain/document";
import { verifyWorkOpening, type VerifiedWorkOpening } from "@/domain/serverSync/work-opening";
import type { SyncState } from "@/domain/sync/states";
import { NO_OBSERVATION, type SourceObservation } from "@/editor";
import type { AtomicDexieJournal } from "@/lib/journal/atomic-dexie-journal";
import { failureOf, type SaverFailure } from "@/lib/journal/local-document-saver";
import type { DrainJournal, DrainRunner } from "@/lib/sync/drain-runner";
import { unmarkInlineAtoms } from "../../../packages/editor-core/src/document/forensics/replay/edit-steps-versioned-browser-replayer";
import type { EvidenceCompute } from "../../../packages/editor-core/src/editor/evidence-compute";
import { isForeign } from "../../../packages/editor-core/src/editor/foreign-steps";
import { tiptapToCanonicalV4, tiptapToCanonicalV5 } from "../../../packages/editor-core/src/editor/interop-v4";
import { noPause, type MainThreadPause } from "../../../packages/editor-core/src/editor/main-thread-pause";
import { changeOrigin } from "../../../packages/editor-core/src/editor/source";
import { UnsentChanges } from "../../../packages/editor-core/src/editor/unsent-changes";
import { UnsentKeeper, keptOf } from "../../../packages/editor-core/src/journal/unsent-keeper";
import type { UnsentOpened } from "../../../packages/editor-core/src/journal/unsent-rows";
import { UnsentDrain } from "../../../packages/editor-core/src/sync/runner/unsent-drain";
import type { EvidenceSnapshot, NetworkSignal } from "./evidence-session";

/** How long until the server is asked again for the others' changes, or the sheet whether it takes them. */
export const PULL_AGAIN_MS = 2_000;
/** Why nothing goes out although the server refused no shipment: its record does not continue what stands here. */
export const APART = "apart";

export type SegmentsRead =
  | { status: "read"; segments: readonly { revision: number; segment: Uint8Array }[] }
  | { status: "unavailable" | "unauthenticated" };

export type CollabSessionDeps = {
  readonly journal: Pick<AtomicDexieJournal, "readVerifiedWork" | "readEvidence" | "startEvidence" | "openUnsent" | "writeUnsent" | "giveBackUnsent" | "readReturned">;
  readonly documentId: string;
  readonly schemaVersion: 4 | 5;
  readonly open: () => Promise<OpenOutcome>;
  /** The segments the server holds after `revision`, oldest first. */
  readonly segmentsAfter: (revision: number) => Promise<SegmentsRead>;
  /** The drain runner of today's session, over the journal given here. */
  readonly createRunner: (work: OpenedWork, verified: VerifiedWorkOpening, journal: DrainJournal) => DrainRunner;
  readonly network: NetworkSignal;
  readonly compute: EvidenceCompute;
  readonly pause?: MainThreadPause;
  readonly watchSubmission?: (onClosed: () => void) => () => void;
  readonly now?: () => Date;
  readonly newId?: () => string;
  readonly setTimer?: (run: () => void, ms: number) => unknown;
  readonly clearTimer?: (handle: unknown) => void;
};

/** `refusal`: the named reason nothing more goes out, until the author gives the shipment up or the work is opened anew. */
export type CollabSnapshot = EvidenceSnapshot & { readonly refusal: string | null };

export type CollabLoad =
  /** The confirmed document the sheet is made of; `attach` then puts back what waits. */
  | { kind: "ready"; document: VersionedDocument }
  /** The record needs today's session first; nothing was written. */
  | { kind: "single" }
  | { kind: "unavailable" };

const SINGLE: ReadonlySet<unknown> = new Set(["queue_not_empty", "sticky_state", "evidence_stopped"]);
const HALTING: ReadonlySet<SaverFailure> = new Set(["corrupt", "stale", "unavailable"]);
const codeOf = (error: unknown) => (error as { code?: unknown } | null)?.code;

type Attached = { readonly changes: UnsentChanges; readonly keeper: UnsentKeeper; readonly drain: UnsentDrain; runner: DrainRunner | null };

export class CollabSession {
  private work: OpenedWork | null = null;
  private verified: VerifiedWorkOpening | null = null;
  private opened: UnsentOpened | null = null;
  private profile: string | null = null;
  private sheet: Attached | null = null;
  private loadFailure: SaverFailure | null = null;
  private closedBy: "submission" | null = null;
  private closed = false;
  private paused = false;
  private gen = 0;
  private cleanGen = 0;
  private writes = 0;
  private syncing = false;
  private leftNetwork = false;
  private syncedHere = false;
  private manualOnly = false;
  private unanswered = false;
  private apart = false;
  private pullWanted = false;
  private stepping: Promise<void> | null = null;
  private stepAgain = false;
  private opening: Promise<void> | null = null;
  private timer: unknown = null;
  private unlisten: () => void = () => {};
  private readonly listeners = new Set<(snapshot: CollabSnapshot) => void>();
  private readonly commitListeners = new Set<(receipt: { revision: number; segmentHash: string }) => void>();

  constructor(private readonly deps: CollabSessionDeps) {}

  private at = () => this.deps.now?.() ?? new Date();
  private newId = () => this.deps.newId?.() ?? crypto.randomUUID();

  snapshot(): CollabSnapshot {
    const failure = this.closedBy ? null : this.failure;
    const refusal = this.closedBy ? null : this.apart ? APART : this.sheet?.changes.refused ?? null;
    const refused = refusal !== null || (!this.closedBy && this.manualOnly && this.sheet?.changes.sending === "frozen");
    const state = this.state(failure, refused);
    const submitted = this.closedBy === "submission" || this.work?.submitted === true;
    return {
      ...(state === "ERROR" && this.unanswered && !failure && !refused && !submitted ? { awaitingReply: true as const } : {}),
      state, receiptVerified: this.syncedHere && state === "SYNCED", failure, capacity: "ok", closedBy: this.closedBy, refused, submitted,
      stopped: false, unconfirmed: this.unconfirmed(failure), refusal,
    };
  }

  private get failure(): SaverFailure | null {
    const failed = this.sheet?.keeper.failed ?? null;
    return this.loadFailure ?? (failed === null ? null : failureOf(failed));
  }

  private get ended(): boolean {
    return this.closed || this.closedBy !== null;
  }

  private unconfirmed(failure: SaverFailure | null): boolean {
    return this.sheet === null || failure !== null || this.apart || this.gen !== this.cleanGen || this.sheet.changes.waiting;
  }

  private state(failure: SaverFailure | null, refused: boolean): SyncState {
    if (this.closedBy) return "LOCAL_DURABLE";
    if (failure) return "ERROR";
    if (!this.sheet) return "EDITING";
    if (this.gen !== this.cleanGen) return this.writes > 0 ? "SAVING_LOCAL" : "EDITING";
    if (refused) return "ERROR";
    if (this.syncing && !this.leftNetwork && this.deps.network.online()) return "SYNCING";
    if (this.sheet.changes.waiting) return this.sheet.drain.state === "ERROR" ? "ERROR" : "LOCAL_DURABLE";
    return this.syncedHere ? "SYNCED" : "LOCAL_DURABLE";
  }

  subscribe(listener: (snapshot: CollabSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  onCommitted(listener: (receipt: { revision: number; segmentHash: string }) => void): () => void {
    this.commitListeners.add(listener);
    return () => { this.commitListeners.delete(listener); };
  }

  async load(): Promise<CollabLoad> {
    const { journal, documentId } = this.deps;
    try {
      const answer = await this.openSafely();
      this.verified = answer.status === "opened" ? await this.verify(answer.work)
        : answer.status === "unavailable" ? await this.storedOpening() : null;
      if (this.closed || !this.verified) return this.halt("unavailable");
      if (answer.status === "opened") this.work = answer.work;
      let opened = await this.openRecord();
      // The old app took the server's version or threw the record away, the rows make no whole, or the server's own record
      // does not hold the base they stand on: nothing goes out by itself, every word of it is offered to the author. An old
      // record that still covers them then says `single`, and its author takes the server's version there.
      if ((opened.since !== "same" && opened.since !== "wrote") || !this.standsOnServer(opened)) {
        await journal.giveBackUnsent(documentId, this.at().toISOString());
        opened = await this.openRecord();
      }
      if (this.closed || opened.base === null) return this.halt("unavailable");
      this.opened = opened;
      this.profile = this.work?.evidenceProfileId ?? (await journal.readEvidence(documentId, this.verified)).meta?.evidenceProfileId ?? null;
      if (this.profile === null) return this.halt("unavailable");
      this.pullWanted = opened.work.stale || (this.work !== null && this.work.currentRevision > opened.work.revision);
      if (this.work?.submitted) this.closedBy = "submission";
      return { kind: "ready", document: JSON.parse(new TextDecoder().decode(opened.base)) as VersionedDocument };
    } catch (error) {
      if (SINGLE.has(codeOf(error))) {
        this.closed = true;
        return { kind: "single" };
      }
      return this.halt(failureOf(error));
    }
  }

  private halt(failure: SaverFailure): CollabLoad {
    this.loadFailure = failure;
    this.emit();
    return { kind: "unavailable" };
  }

  /** The record of this work, over the server's document when nothing here waits. */
  private async openRecord(): Promise<UnsentOpened> {
    const { journal, documentId } = this.deps;
    const at = this.at().toISOString();
    // Refused while anything here waits; `openUnsent` then says what the record needs.
    if (this.work && this.verified) await journal.startEvidence(documentId, this.work, at, this.verified).catch(() => undefined);
    return journal.openUnsent(documentId, at);
  }

  /** At the revision the server answered with, its document and the head of its chain are known, and must be these. */
  private standsOnServer({ work: { revision, head, sha256 } }: UnsentOpened): boolean {
    if (!this.work || this.work.currentRevision > revision) return true;
    return this.work.currentRevision === revision && this.work.headSegmentHash === head.segmentHash && this.work.documentHash === sha256;
  }

  /** The sheet, made of the document `load` gave and running with `simultaneousPlugins`; what waits is put back on it. */
  async attach(editor: Editor): Promise<void> {
    const { opened, profile, deps } = this;
    if (!opened || profile === null || this.sheet || this.closed) throw new Error("CollabSession.attach() after a ready load(), once");
    const { documentId, schemaVersion, compute, journal, pause = noPause } = deps;
    const { revision, head } = opened.work;
    const changes = new UnsentChanges(editor, schemaVersion, revision, { predecessorSegmentHash: head.segmentHash, sequenceFrom: head.lastSequenceTo + 1 },
      { documentId, sessionId: this.newId(), evidenceProfileId: profile }, this.newId, pause, compute);
    const keeper = new UnsentKeeper({
      journal, changes, now: () => this.at().getTime(), digest: (document: PmNode) => compute.digest(document.toJSON(), schemaVersion),
      text: () => {
        const made = (schemaVersion === 5 ? tiptapToCanonicalV5 : tiptapToCanonicalV4)(unmarkInlineAtoms(editor.state.doc).toJSON());
        if (!made.ok) throw new Error("The sheet has no stored form");
        return made.doc as unknown as VersionedDocument;
      },
    }, opened);
    // A refusal is asked about once more after a reload, as in today's session: the same bytes under the same key.
    changes.restore({ ...keptOf(opened), refused: null });
    const drain = new UnsentDrain(documentId, changes, async (text) => { if (!(await keeper.save(text))) throw keeper.failed; }, this.at);
    this.sheet = { changes, keeper, drain, runner: null };
    await keeper.save();
    if (this.ended) return this.emit();
    this.startRunner();
    const unwatch = deps.watchSubmission?.(() => this.closeBySubmission());
    const unOnline = deps.network.onOnline(() => { this.pullWanted = true; this.retryOpen(); this.kick(); });
    const unOffline = deps.network.onOffline?.(() => { this.leftNetwork = this.syncing; this.emit(); });
    this.unlisten = () => { unwatch?.(); unOnline(); unOffline?.(); };
    this.emit();
    this.retryOpen();
    this.kick();
  }

  private startRunner(): void {
    if (this.sheet && this.work && this.verified) this.sheet.runner = this.deps.createRunner(this.work, this.verified, this.sheet.drain);
  }

  /** One dispatch of the editor. This writer's own part of it is named and goes to the journal at once. */
  record(transactions: readonly Transaction[], observation: SourceObservation = NO_OBSERVATION, at = this.at().getTime()): void {
    if (!this.sheet || this.closed) return;
    const own = transactions.filter((tr) => !isForeign(tr));
    if (!own.some((tr) => tr.docChanged)) return;
    this.sheet.changes.note(own, changeOrigin(own, observation, at));
    if (this.closedBy) return;
    this.gen += 1;
    this.emit();
    void this.save();
  }

  /** What is typed from here on never shares a segment with what came before. */
  sealEditBoundary(): void {
    this.sheet?.changes.seal();
  }

  /** The author paused: what is kept goes out. */
  async propose(): Promise<void> {
    await this.save();
    this.retryOpen();
    this.kick();
  }

  /** Before an orderly leave and a sign-out: with the text an older app would show. */
  leave(): Promise<void> {
    return this.save(true);
  }

  private async save(text = false): Promise<void> {
    if (!this.sheet || this.ended) return;
    const { gen, sheet } = this;
    const fresh = gen !== this.cleanGen;
    this.writes += 1;
    const kept = await sheet.keeper.save(text);
    this.writes -= 1;
    if (kept && gen > this.cleanGen) this.cleanGen = gen;
    if (kept && fresh) {
      this.unanswered = false;
      sheet.drain.saved();
    }
    this.emit();
  }

  /** The server has something newer (a notice of another writer's save). */
  pull(): void {
    this.pullWanted = true;
    this.kick();
  }

  /** The author gives up a shipment the server refused for good; its text becomes returned text. False: not now, ask again. */
  async release(): Promise<boolean> {
    if (!this.sheet || this.ended || !this.sheet.changes.release()) return false;
    this.pullWanted = true;
    await this.save();
    this.kick();
    return true;
  }

  async settled(): Promise<void> {
    while (this.stepping || this.opening) await (this.stepping ?? this.opening);
  }

  pause(): void {
    this.paused = true;
    this.clearTimer();
  }

  resume(): void {
    this.paused = false;
    this.kick();
  }

  close(): void {
    this.closed = true;
    this.clearTimer();
    this.unlisten();
    this.sheet?.keeper.close();
    this.deps.compute.close();
    this.commitListeners.clear();
  }

  /** What a sign-out would lose: the changes that wait and every text the author has not taken. */
  async heldRows(): Promise<number> {
    return (this.sheet?.changes.kept().changes.length ?? 0) + (await this.deps.journal.readReturned(this.deps.documentId)).length;
  }

  private closeBySubmission(): void {
    if (this.ended) return;
    this.closedBy = "submission";
    this.clearTimer();
    this.sheet?.keeper.close();
    this.deps.compute.close();
    this.emit();
  }

  private kick(): void {
    if (this.stepping) {
      this.stepAgain = true;
      return;
    }
    if (!this.mayStep()) return;
    this.clearTimer();
    this.stepAgain = false;
    this.stepping = this.steps().finally(() => {
      this.stepping = null;
      this.syncing = false;
      this.emit();
      if (this.stepAgain) this.kick();
    });
  }

  private mayStep(): boolean {
    const { failure } = this;
    return this.sheet?.runner != null && !this.ended && !this.paused && !this.apart && (failure === null || !HALTING.has(failure)) && this.deps.network.online();
  }

  private async steps(): Promise<void> {
    try {
      while (this.mayStep() && (await this.step(this.sheet!))) this.emit();
    } catch {
      // A write that failed is the keeper's to tell; everything stays on the sheet, and the next save or `online` tries again.
    }
  }

  /** One request and what follows from it. True: go on at once. */
  private async step({ changes, drain, runner }: Attached): Promise<boolean> {
    // An unanswered shipment goes first: the server knows its key, and others' changes cannot be put under it.
    if (this.pullWanted && changes.sending !== "frozen") {
      this.pullWanted = false;
      const read = await this.deps.segmentsAfter(changes.base.revision).catch((): SegmentsRead => ({ status: "unavailable" }));
      if (this.ended) return false;
      const taken = read.status === "read" ? await changes.receive(read.segments) : "waiting";
      if (this.ended) return false;
      if (taken === "refused") {
        this.apart = true;
        return false;
      }
      await this.save();
      if (taken === "waiting") {
        this.pullWanted = true;
        this.later(PULL_AGAIN_MS);
        return false;
      }
    }
    const shipment = await changes.next();
    if (shipment === null || this.ended) {
      await this.save();
      return false;
    }
    drain.offer(shipment);
    this.leftNetwork = false;
    this.syncing = true;
    this.emit();
    const result = await runner!.step(this.deps.documentId);
    this.syncing = false;
    this.manualOnly = result.kind === "needs_retry";
    if (result.kind === "waiting") this.later(Math.max(0, result.notBefore - this.at().getTime()));
    if (result.kind !== "sent") return false;
    this.unanswered = result.unansweredId !== undefined;
    if (result.ackedRevision !== null) {
      this.syncedHere = true;
      for (const listener of [...this.commitListeners]) {
        try { listener({ revision: result.ackedRevision, segmentHash: shipment.segmentHash }); } catch { /* Observers never affect saving. */ }
      }
    }
    if (changes.sending === "stale") this.pullWanted = true;
    return changes.refused === null;
  }

  private later(ms: number): void {
    this.clearTimer();
    const set = this.deps.setTimer ?? ((run, wait) => setTimeout(run, wait));
    this.timer = set(() => { this.timer = null; this.kick(); }, ms);
  }

  private clearTimer(): void {
    if (this.timer === null) return;
    (this.deps.clearTimer ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>)))(this.timer);
    this.timer = null;
  }

  /** Asks for the work again while only its stored opening is known. */
  private retryOpen(): void {
    if (this.work || this.opening || this.paused || this.ended || !this.sheet || !this.deps.network.online()) return;
    this.opening = this.openSafely().then(async (answer) => {
      if (answer.status !== "opened") return;
      const verified = await this.verify(answer.work);
      if (this.ended || this.work) return;
      if (!verified) {
        this.loadFailure = "unavailable";
        return;
      }
      this.verified = verified;
      this.work = answer.work;
      if (answer.work.submitted) return this.closeBySubmission();
      this.pullWanted = true;
      this.startRunner();
      this.kick();
    }).finally(() => {
      this.opening = null;
      this.emit();
    });
  }

  private async openSafely(): Promise<OpenOutcome> {
    try {
      return await this.deps.open();
    } catch {
      return { status: "unavailable" };
    }
  }

  private async verify(work: OpenedWork): Promise<VerifiedWorkOpening | null> {
    const { documentId, schemaVersion } = this.deps;
    if (work.documentId !== documentId || work.schemaVersion !== schemaVersion) return null;
    const proof = work.revisionZeroHash === undefined ? undefined : { documentId, sha256: work.revisionZeroHash };
    const verified = await verifyWorkOpening(documentId, work, proof).catch(() => null);
    return verified?.schemaVersion === schemaVersion ? verified : null;
  }

  private async storedOpening(): Promise<VerifiedWorkOpening | null> {
    const stored = await this.deps.journal.readVerifiedWork(this.deps.documentId).catch(() => null);
    return stored?.schemaVersion === this.deps.schemaVersion ? stored : null;
  }

  private emit(): void {
    const snapshot = this.snapshot();
    for (const listener of this.listeners) {
      try {
        listener(snapshot);
      } catch (error) {
        queueMicrotask(() => { throw error; });
      }
    }
  }
}
