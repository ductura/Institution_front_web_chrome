/**
 * F-8 3d-2c2 (DAN-37, contract #476 c.6391714810): the saving of a document
 * with evidence in `/student/nastavi-pisati?zadatak=`, with the surface `LocalDocument` already
 * uses from `LocalDocumentSaver` (`load`, `edit`, `propose`, `settled`,
 * `snapshot`, `subscribe`) and `record`, `pause`, `resume`, `close`.
 *
 * - Every change the editor applies is recorded with its source; each local
 *   save turns the closed events into segments, replays each over the
 *   journal's snapshot (W2) and saves it (`saveSegment`). A stop of the
 *   recorder or a failed replay saves the text without evidence
 *   (`saveUncovered`), and nothing is recorded or chained after it (W3).
 * - The head of the chain and the sequence always come from the journal,
 *   never from this object (D4); the `localSeq` it expects is its own, so a
 *   write of another instance is `stale`.
 * - The drain runs only while the browser reports a network (G2,
 *   c.6393716541) and at most one step at a time. SYNCED is shown only from
 *   the journal's meta after a receipt verified in this page session (W1,
 *   G3): a reload starts at LOCAL_DURABLE.
 *
 * React-free; the adapters come in through `EvidenceSessionDeps`
 * (`src/client/evidence-session-deps.ts` in the browser).
 */

import type { Node as PmNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";

import type { OpenedWork, OpenOutcome } from "@/client/evidence-ingest";
import { withinHoldLimit } from "@/client/logout-hold";
import { validateDocument, validateDocumentV4, validateDocumentV5, validateVersionedDocument, type CanonicalDocument, type CanonicalDocumentV3, type CanonicalDocumentV4, type CanonicalDocumentV5, type VersionedDocument } from "@/domain/document";
import type { AsyncEvidenceStepReplayerV2 } from "@/domain/forensics/evidence-replay-v2";
import type { JcsJsonValue } from "@/domain/forensics/jcs";
import { MAX_DOCUMENT_SNAPSHOT_BYTES } from "@/domain/document/snapshot";
import type {
  EvidenceResolution, EvidenceSegmentTransaction, EvidenceStop, JournalContents, SalvageCopy, SyncMeta,
} from "@/domain/sync/journal-types";
import { restoreSyncState } from "@/domain/sync/restore";
import type { SyncState } from "@/domain/sync/states";
import { CaptureError, EvidenceRecorder, type BuiltSegment, NO_OBSERVATION, recordWithSource, type SourceObservation } from "@/editor";
import { computeInThread, type EvidenceCompute } from "../../../packages/editor-core/src/editor/evidence-compute";
import { rewriteQueuedSegments } from "../../../packages/editor-core/src/editor/rewrite-queued";
import type { MainThreadPause } from "../../../packages/editor-core/src/editor/main-thread-pause";
import type { EvidenceSource } from "@/domain/forensics/evidence-segment-v2";
import { verifyWorkOpening, type VerifiedWorkOpening } from "@/domain/serverSync/work-opening";
import type { AtomicDexieJournal } from "@/lib/journal/atomic-dexie-journal";
import {
  failureOf, type LoadResult, type SaverFailure, type SaverSnapshot,
} from "@/lib/journal/local-document-saver";
import type { DrainRunner } from "@/lib/sync/drain-runner";
import { canonicalizeJcs } from "../../../packages/editor-core/src/document/forensics/jcs";
import { paragraphRestoreOf, type ParagraphRestore } from "./paragraph-restore";
import type { EditBoundary } from "./isolated-edit";

/** A document without its block ids, which differ when the same text came another way; anything else that differs counts. */
const contentOf = (document: unknown): string =>
  JSON.stringify(JSON.parse(canonicalizeJcs(document)), (key, value: unknown) => (key === "id" ? undefined : value));

/** How long a choice between two texts waits for the server's own version before the author may decide again. */
const SERVER_ANSWER_LIMIT_MS = 30_000;

export type EvidenceJournal = Pick<AtomicDexieJournal, "readEvidence" | "startEvidence" | "saveSegment" | "saveUncovered">
  /** PIL-K-V3-OPORAVAK: the way out of a sticky state and its kept copies; without them `adoptServer` and `salvage` do nothing. */
  & Partial<Pick<AtomicDexieJournal, "adoptServerEvidence" | "readSalvage" | "readKept" | "reopenConflict">>
  /** Queued rows the server refuses for good, in a form it takes; without it they stay as they are. */
  & Partial<Pick<AtomicDexieJournal, "replaceQueuedSegments">>
  /** PIL-K-V3-BEZ-MREZE: the stored verified opening; without it a v3 work opens only with the server's answer. */
  & Partial<Pick<AtomicDexieJournal, "readVerifiedWork" | "readRestoreIntents" | "completeRestoreIntent">>;

/**
 * What `adoptServer` did: the journal took the server's version (the session
 * is closed, a new one loads it), the server's answer could not be had or
 * verified for this work (nothing written), or the journal refused it with
 * its code (nothing written; `confirmation_required` asks the author first).
 */
export type AdoptResult =
  /**
   * KR-V4-RESOLUTION: `keptOver` only when the take left CONFLICT: the revision
   * the local text was written on, for `keepLocal` of the next session.
   */
  | { kind: "adopted"; meta: SyncMeta; keptOver?: number }
  | { kind: "unavailable" }
  /** ED-86: the server says the sign-in ended (`unauthenticated`); nothing written, the author signs in again. */
  | { kind: "signed-out" }
  | { kind: "refused"; code: string };

/** ED-86: the server's version read for the difference, or why there is none. */
export type ServerVersionRead =
  | { kind: "version"; doc: SheetDocument; revision: number }
  | { kind: "signed-out" }
  | { kind: "none" };

/**
 * Whether the browser reports a network, and a call on each `online` event.
 * `onOffline` (WEB-SAVE-STATUS-OFFLINE-UZROK): a call on each `offline` event,
 * so a step the network left behind stops showing SYNCING at once.
 */
export type NetworkSignal = {
  online(): boolean;
  onOnline(listener: () => void): () => void;
  onOffline?(listener: () => void): () => void;
};

/** The server's answer to one restore label: taken, worth asking again, or never to be taken. */
export type RestoreLabelAnswer = "recorded" | "retry" | "final";

export type EvidenceSessionDeps = {
  journal: EvidenceJournal;
  documentId: string;
  /** `openWork(assignmentId)`; a throw counts as `unavailable`. */
  open: () => Promise<OpenOutcome>;
  replayer: () => AsyncEvidenceStepReplayerV2<PmNode>;
  /**
   * PERF-2: lets the page paint and take keys between the steps of a segment's
   * build and replay. It only waits, so every byte and hash stays the same.
   * Absent: no pause.
   */
  pause?: MainThreadPause;
  /**
   * PERF-6: where the projection, the hashes and the replay of a save run (the page: its own worker).
   * Absent: this thread, with `replayer` and `pause`. Either way the bytes are the same.
   */
  compute?: EvidenceCompute;
  /**
   * The drain runner over this journal, verifying receipts with `work`'s keys
   * only; `verified` is given for a v3 work only, whose rows the journal reads
   * and the transport checks against it.
   */
  createRunner: (work: OpenedWork, verified?: VerifiedWorkOpening) => DrainRunner;
  /**
   * PIL-K-SPREMANJE-V3: 3 when the page built the sheet with the v3 schema
   * for a work the server confirmed as v3. Absent is the v1 session, whose
   * document, journal and evidence stay byte for byte as before. A v3 session
   * opens only once the server's answer is verified as this v3 work.
   * KR-V4-WEB: 4 the same way, for a work the server confirmed as v4.
   * ED-OGL-POPISI: 5 the same way, only for a work the server confirmed as v5.
   */
  schemaVersion?: 3 | 4 | 5;
  network: NetworkSignal;
  /**
   * Calls back when the commit route answers 409 `not_accepting`: a
   * submission closed the package (3d-2c2a §4, DAN-289 A1). Without it the
   * session never closes by submission.
   */
  watchSubmission?: (onClosed: () => void) => () => void;
  /**
   * The evidence profile the journal keeps for the document, for building
   * segments while the open route cannot be reached (O3 b, c.6392622568).
   * The browser adapter reads `meta.evidenceProfileId`, which `startEvidence`
   * stores; without one (an older record) segments wait for a successful
   * `open` (O3 a).
   */
  storedProfile?: (meta: SyncMeta | null) => string | null;
  now?: () => Date;
  /** The drain runner's clock, for its `notBefore`. */
  clock?: () => number;
  newId?: () => string;
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  /**
   * Records only an exact revision whose receipt the journal already verified. `final`: the server will never take
   * this label; the restored text is signed and saved already, so the intent is let go instead of asked forever.
   */
  recordRestore?: (fromRevision: number, revision: number, blockId?: string) => Promise<RestoreLabelAnswer>;
};

/** The session's snapshot; `closedBy` tells the editor to turn read-only (3d-2c2b). */
export type EvidenceSnapshot = SaverSnapshot & {
  closedBy: "submission" | null;
  /**
   * INT-11: a receipt passed the Ed25519 check in this page session and the
   * shown state is SYNCED. The status bar reads this, never the state alone.
   */
  receiptVerified: boolean;
  /** R-51: the server's minute in the last receipt verified in this page session, also while newer changes wait. Display only. */
  confirmedAt?: string;
  /**
   * OPORAVAK-SLANJA: the server takes no more changes of this device's text until the author chooses a text
   * (`adoptServer` with "undelivered"): its oldest owed row was refused for good, or the recorder stopped and nothing is owed.
   */
  undelivered?: true;
  /** A send went unanswered and the current text is still in the local journal. Display only. */
  awaitingReply?: true;
  /** The server's document is whole but this page cannot read it: a newer page wrote it. Set only as the load halts. */
  unreadable?: true;
  /**
   * The server refused the last row and nothing sends it again by itself
   * (3d-2c2 §3): a refusal for good (`meta.refusedLocalSeq`), or a 426 or an
   * unreadable answer the drain holds for a manual retry. Only a reload sends
   * it again.
   */
  refused: boolean;
  /**
   * The work is submitted (DAN-215, K7c/K7d): closed by submission here, or
   * confirmed by the server's open answer whatever stopped the load, such as
   * a sticky CONFLICT or RECOVERY_REQUIRED that returns before `closedBy` is
   * set (review codex:cxcr1742, c.6726896384). It changes nothing else.
   */
  submitted: boolean;
  /**
   * DAN-699 (#1876): the recorder stopped, so what is written from here on
   * stays on this device and the server never takes it. Set from the stop
   * itself or from `meta.evidenceStopped` after a reload; never with a
   * closed package.
   */
  stopped: boolean;
  /**
   * The text on this device may hold changes the server has not confirmed
   * (DAN-314, review c.6779406784): a change inside the save debounce or on
   * its way to the journal, a row owed (offline, refused), a failure, a stop
   * of the evidence, a sticky state, or no load yet. An answer to a revision
   * request names the server's current revision, so it waits for `false`.
   */
  unconfirmed: boolean;
};

/** What the sheet proposes: a v1 document, or a v3 one for a v3 session. */
export type SheetDocument = CanonicalDocument | CanonicalDocumentV3 | CanonicalDocumentV4 | CanonicalDocumentV5;

type Candidate = { doc: SheetDocument; gen: number; marks: number };
/** A revision the server confirmed with a verified receipt, and the document it holds (PM1-R01). */
export type ConfirmedRevision = { revision: number; document: VersionedDocument };
type Contents = JournalContents<EvidenceSegmentTransaction, VersionedDocument>;

const STICKY: ReadonlySet<SyncState> = new Set(["CONFLICT", "RECOVERY_REQUIRED"]);
const HALTING: ReadonlySet<SaverFailure> = new Set(["corrupt", "stale", "unavailable"]);
const decoder = new TextDecoder();

export class EvidenceSession {
  private loaded = false;
  private halted = false;
  private closed = false;
  private paused = false;
  private failure: SaverFailure | null = null;
  private unreadable = false;
  /** The journal's meta state as last read or written; SYNCED is shown only with `syncedHere`. */
  private stored: SyncState | null = null;
  private syncedHere = false;
  private confirmedAt: string | null = null;
  /** Rows owed as last read or written; SYNCING is shown only while a step runs for them (P2). */
  private owed = 0;
  private syncing = false;
  /**
   * WEB-SAVE-STATUS-OFFLINE-UZROK: the browser lost its network while the
   * running step was in flight. Its request may never be answered, so the
   * step is no longer shown as SYNCING, even once the network returns; the
   * text is in the journal (LOCAL_DURABLE) and the row stays owed until an
   * answer. Only what is shown changes: the step, its row and the journal
   * are left as they are, so nothing is lost or sent twice.
   */
  private stepOffline = false;
  private unansweredId: string | undefined;
  private waitingSeq: number | null = null;
  private seq = 0;
  private gen = 0;
  private cleanGen = 0;
  private recorded = 0;
  private stopped: EvidenceStop | null = null;
  /** §4: a submission closed the package; nothing is written or sent from here. */
  private closedBy: "submission" | null = null;
  private refused = false;
  /** The drain's last step held the front row for a manual retry (426, unreadable answer). */
  private manualOnly = false;
  private profile: string | null = null;
  private work: OpenedWork | null = null;
  /** A v3 session's work as verified at load; the journal takes v3 only with it. */
  private verified: VerifiedWorkOpening | null = null;
  private runner: DrainRunner | null = null;
  private recorder: EvidenceRecorder | null = null;
  private sessionId = "";
  private next: Candidate | null = null;
  /**
   * A segment taken from the recorder whose journal write has not succeeded.
   * Its events are no longer in the recorder, so the next save writes this
   * segment first instead of losing them; a failed write leaves the journal
   * as it was, so the segment still fits its head.
   */
  private unsaved: BuiltSegment | null = null;
  /** KR-V4-RESOLUTION: the next covered segment keeps the local text over a conflict (`keepLocal`). */
  private resolution: EvidenceResolution | null = null;
  /** OPORAVAK-SLANJA: that segment holds a text kept after steps that were not received. */
  private stepsNotReceived = false;
  /** R-143: the cause of that mark, when the journal shows it. */
  private interruption: "offline" | undefined;
  private restoreFromRevision: number | null = null;
  /** R-205: paragraphs put back whose segment is not saved yet, in the order of the changes. */
  private paragraphRestores: ParagraphRestore[] = [];
  private restoreFlight: Promise<void> | null = null;
  private restoreAgain = false;
  private restoreTimer: unknown = null;
  private restoreRetryMs = 1000;
  private readonly recordedRestores = new Map<string, number>();
  /** Labels the server answered it will never take: their intents are gone, so the UI must stop waiting. */
  private readonly refusedRestores = new Map<string, number>();
  private saving = false;
  /** `adoptServer` runs: no write or drain step starts until the journal answered. */
  private adopting = false;
  private flight: Promise<void> | null = null;
  private stepping: Promise<void> | null = null;
  private stepAgain = false;
  private opening: Promise<void> | null = null;
  private reconnectPending = false;
  private timer: unknown = null;
  private unlisten: () => void = () => {};
  private unwatch: () => void = () => {};
  private readonly listeners = new Set<(snapshot: EvidenceSnapshot) => void>();
  private readonly confirmedListeners = new Set<(confirmed: ConfirmedRevision) => void>();
  private readonly commitListeners = new Set<(receipt: { revision: number; segmentHash: string }) => void>();
  /** PM1-R01: the server revision the load's document is, when nothing was owed at load; else null. */
  private loadedAt: number | null = null;
  /** ED-POB-16: the text of this device the author kept, still to go into the loaded sheet. */
  private kept: { document: SheetDocument; over?: number; stepsNotReceived?: true; interruption?: "offline" } | null = null;
  private readonly id: string;
  private readonly now: () => Date;
  private readonly clock: () => number;
  private readonly newId: () => string;
  private readonly compute: EvidenceCompute;

  constructor(private readonly deps: EvidenceSessionDeps) {
    this.id = deps.documentId;
    this.compute = deps.compute ?? computeInThread(deps.replayer, deps.pause);
    this.now = deps.now ?? (() => new Date());
    this.clock = deps.clock ?? Date.now;
    this.newId = deps.newId ?? (() => crypto.randomUUID());
  }

  snapshot(): EvidenceSnapshot {
    // §4: the refused row stays on the device; that is no failure of this device.
    const failure = this.closedBy ? null : this.failure;
    // Tied to the held row, not to ERROR: a later local save writes
    // LOCAL_DURABLE while the same row is still refused (review #811 c.6419592134).
    const refused = !this.closedBy && this.owed > 0 && (this.refused || this.manualOnly);
    const submitted = this.submitted;
    const stopped = !this.closedBy && this.stopped !== null;
    const state = this.state();
    const waiting = state === "ERROR" && this.waitingSeq === this.seq && this.loaded && !this.ended && !this.halted &&
      !this.saving && !this.unsaved && !failure && !refused && !stopped && !submitted && this.owed > 0;
    const undelivered = this.loaded && !this.ended && !this.halted && !submitted &&
      (this.owed > 0 ? this.refused : stopped);
    return { ...(this.unreadable ? { unreadable: true as const } : {}), ...(waiting ? { awaitingReply: true as const } : {}), ...(undelivered ? { undelivered: true as const } : {}), state, receiptVerified: this.syncedHere && state === "SYNCED",
      ...(this.confirmedAt === null ? {} : { confirmedAt: this.confirmedAt }), failure, capacity: "ok", closedBy: this.closedBy, refused, submitted, stopped, unconfirmed: this.unconfirmed() };
  }

  /** Read only; see `EvidenceSnapshot.unconfirmed`. */
  private unconfirmed(): boolean {
    return !this.loaded || this.halted || this.failure !== null || this.stopped !== null ||
      this.owed > 0 || this.syncing || this.saving || this.next !== null || this.unsaved !== null ||
      this.gen !== this.cleanGen || (this.stored !== null && STICKY.has(this.stored));
  }

  subscribe(listener: (snapshot: EvidenceSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  /**
   * Reads the journal and opens the work at once (§2 Otvaranje). Writes only
   * `startEvidence`, and only for the provider's own document with nothing
   * owed, not stopped and not sticky; otherwise the journal's chain goes on.
   */
  async load(): Promise<LoadResult<SheetDocument>> {
    if (this.loaded || this.halted) throw new Error("EvidenceSession.load() runs once");
    const { journal } = this.deps;
    const startedOffline = !this.deps.network.online();
    let contents: Contents;
    let opened: OpenOutcome;
    try {
      if (this.deps.schemaVersion !== undefined) {
        // The journal holds a v3 (or v4) work only under its verified opening, so the
        // answer comes first; without it nothing is read or written.
        opened = await this.openSafely();
        if (this.closed) return { kind: "unavailable" };
        // PIL-K-V3-BEZ-MREZE: the server's answer, when there is one, decides;
        // only no answer at all opens the work from its stored verified opening.
        this.verified = opened.status === "opened"
          ? await verifiedAs(this.deps.schemaVersion, this.id, opened.work)
          : opened.status === "unavailable" ? await this.storedAs(this.deps.schemaVersion) : null;
        if (this.closed) return { kind: "unavailable" };
        if (!this.verified) {
          this.unreadable = opened.status === "opened" && await fromNewerPage(this.deps.schemaVersion, this.id, opened.work);
          return this.haltLoad("unavailable");
        }
        contents = await this.readJournal();
      } else {
        [contents, opened] = await Promise.all([journal.readEvidence(this.id), this.openSafely()]);
      }
    } catch (error) {
      return this.haltLoad(failureOf(error));
    }
    // close() during the read or the open: nothing is written and nothing listens.
    if (this.closed) return { kind: "unavailable" };
    if (opened.status === "opened") {
      if (opened.work.documentId !== this.id) return this.haltLoad("unavailable");
      this.work = opened.work;
      try {
        if (await this.reopenMoved(opened.work)) contents = await this.readJournal();
      } catch (error) {
        return this.haltLoad(failureOf(error));
      }
      if (this.closed) return { kind: "unavailable" };
      const meta = contents.meta;
      if (contents.pending.length === 0 && meta?.evidenceStopped === undefined && !STICKY.has(meta?.state as SyncState)) {
        try {
          if (this.verified) await journal.startEvidence(this.id, opened.work, this.now().toISOString(), this.verified);
          else await journal.startEvidence(this.id, opened.work, this.now().toISOString());
          contents = await this.readJournal();
        } catch (error) {
          // A journal ahead of a late answer keeps its own chain.
          if (!contents.meta?.evidenceHead) return this.haltLoad(failureOf(error));
        }
      } else if (await this.recoverQueued(contents, opened.work, this.verified)) {
        try {
          contents = await this.readJournal();
        } catch (error) {
          return this.haltLoad(failureOf(error));
        }
      }
    }
    if (this.closed) return { kind: "unavailable" };
    const { meta, snapshot } = contents;
    if (!meta?.evidenceHead || !snapshot) return this.haltLoad("unavailable");
    const document = this.verified ? validAs(this.verified.schemaVersion, snapshot.document) : validateDocument(snapshot.document);
    if (!document.ok) return this.haltLoad("corrupt", { kind: "recovery", reason: "corrupt", document: null });
    const restored = restoreSyncState(contents as unknown as JournalContents);
    // The sequence the way out of a sticky state expects (`adoptServer`).
    this.seq = meta.localSeq;
    if (STICKY.has(restored)) {
      this.halted = true;
      this.stored = restored;
      this.emit();
      return { kind: "recovery", reason: "sticky", document: document.doc };
    }
    this.stored = restored;
    this.owed = contents.pending.length;
    // A reload before the work opens still says the stored refusal.
    this.refused = meta.refusedLocalSeq !== undefined;
    this.stopped = meta.evidenceStopped ?? null;
    this.profile = this.work?.evidenceProfileId ?? this.deps.storedProfile?.(meta) ?? null;
    this.loadedAt = contents.pending.length === 0 ? snapshot.revision : null;
    try {
      const kept = await this.readKept();
      const valid = kept && (this.verified ? validAs(this.verified.schemaVersion, kept.document) : validateDocument(kept.document));
      this.kept = kept && valid?.ok && kept.revision === this.loadedAt
        ? { document: valid.doc, ...(kept.over === undefined ? {} : { over: kept.over }),
          ...(kept.stepsNotReceived ? { stepsNotReceived: true as const } : {}),
          ...(kept.interruption ? { interruption: kept.interruption } : {}) } : null;
    } catch (error) {
      return this.haltLoad(failureOf(error));
    }
    if (this.closed) return { kind: "unavailable" };
    this.loaded = true;
    void this.retryRestores();
    if (this.work?.submitted) {
      // O2 (DAN-289, #756 c.6399602745): a submitted work opens closed, the
      // same as after a 409 `not_accepting`. No recorder, runner, watch or
      // `online` listener starts, so nothing more goes to `/api/evidence/*`;
      // the rows the journal holds stay there, neither sent nor deleted.
      this.closedBy = "submission";
      // Previously verified restore labels may still be owed; this listener never starts an evidence write.
      if (this.deps.recordRestore && this.deps.journal.readRestoreIntents) {
        this.unlisten = this.deps.network.onOnline(() => { void this.retryRestores(); });
      }
      this.emit();
      return { kind: "ready", document: document.doc };
    }
    if (this.work) this.runner = this.verified ? this.deps.createRunner(this.work, this.verified) : this.deps.createRunner(this.work);
    this.recorder = this.verified
      ? new EvidenceRecorder(undefined, this.verified.schemaVersion === 5 ? 5 : this.verified.schemaVersion === 4 ? 4 : 3, this.deps.pause, this.compute)
      : new EvidenceRecorder(undefined, undefined, this.deps.pause, this.compute);
    this.sessionId = this.newId();
    this.unwatch = this.deps.watchSubmission?.(() => this.closeBySubmission()) ?? (() => {});
    const unOnline = this.deps.network.onOnline(() => {
      // A stale request can still be waiting for its failure on reconnect.
      if (this.opening && !this.paused) this.reconnectPending = true;
      else this.retryOpen();
      this.kick();
      void this.retryRestores();
    });
    const unOffline = this.deps.network.onOffline?.(() => this.leftOffline()) ?? (() => {});
    this.unlisten = () => { unOnline(); unOffline(); };
    // A complete outage and reconnect can both precede the listener even
    // when load started online. Give a restored queue one catch-up attempt.
    // retryOpen checks current connectivity and never polls on failure.
    if (opened.status === "unavailable" && (startedOffline || this.owed > 0)) this.retryOpen();
    this.emit();
    this.kick();
    return { kind: "ready", document: document.doc };
  }

  /**
   * ED-POB-16: the text the author kept over exactly the version now loaded, or null. The journal gives it at every
   * load until it is saved into the work, so a closed page or a failed load does not lose it.
   */
  keptText(): { document: SheetDocument; over?: number; stepsNotReceived?: true; interruption?: "offline" } | null {
    return this.kept;
  }

  private async readKept() {
    return await this.deps.journal.readKept?.(this.id, this.verified ?? undefined) ?? null;
  }

  /** ED-POB-16: a kept text whose version the server has moved past goes back to the author's decision. True when it did. */
  private async reopenMoved(work: OpenedWork): Promise<boolean> {
    const kept = await this.readKept();
    if (!kept || work.submitted || work.currentRevision <= kept.revision || !this.deps.journal.reopenConflict) return false;
    await this.deps.journal.reopenConflict(this.id, work.currentRevision, this.now().toISOString(), this.verified ?? undefined);
    return true;
  }

  /**
   * PM1-R01: the server revision the loaded document is, or null when the
   * journal owed rows at load (the document is then ahead of any revision).
   */
  loadedRevision(): number | null {
    return this.loadedAt;
  }

  /**
   * PM1-R01: calls back after a step whose verified receipt left nothing owed,
   * with the confirmed revision and the journal's document, which is then that
   * revision's text. A revision with rows still owed is not reported.
   */
  onConfirmed(listener: (confirmed: ConfirmedRevision) => void): () => void {
    this.confirmedListeners.add(listener);
    return () => { this.confirmedListeners.delete(listener); };
  }

  /** Only the existing drain's verified receipt advances this notification, including when later rows are owed. */
  onCommitted(listener: (receipt: { revision: number; segmentHash: string }) => void): () => void {
    this.commitListeners.add(listener);
    return () => { this.commitListeners.delete(listener); };
  }

  /** Preserve one isolated edit before an asynchronous local read or write can fail. */
  sealEditBoundary(): void {
    this.recorder?.sealSegment();
  }

  /** The source revision travels atomically with the one covered restore segment. */
  withRestore(fromRevision: number, baseRevision: number, apply: () => boolean): boolean {
    if (!Number.isSafeInteger(fromRevision) || fromRevision < 1 || fromRevision > baseRevision ||
        this.restoreFromRevision !== null || !this.deps.journal.readRestoreIntents || !this.deps.journal.completeRestoreIntent) return false;
    const recorded = this.recorded;
    const applied = apply();
    if (applied && this.recorded > recorded && !this.stopped) this.restoreFromRevision = fromRevision;
    return applied;
  }

  /** UI and recovery share this idempotent worker; an answer belongs to this segment and revision only. */
  async recordRestore(target: EditBoundary): Promise<"recorded" | "refused" | "waiting"> {
    if (target.segmentHash === null || this.closed || this.paused) return "waiting";
    await this.retryRestores();
    if (this.closed) return "waiting";
    if (this.recordedRestores.get(target.segmentHash) === target.revision) return "recorded";
    return this.refusedRestores.get(target.segmentHash) === target.revision ? "refused" : "waiting";
  }

  private clearRestoreTimer(): void {
    if (this.restoreTimer === null) return;
    (this.deps.clearTimer ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>)))(this.restoreTimer);
    this.restoreTimer = null;
  }

  private retryRestores(): Promise<void> {
    if (this.restoreFlight) { this.restoreAgain = true; return this.restoreFlight; }
    const { journal, recordRestore } = this.deps;
    if (!this.loaded || !this.work || this.closed || this.paused || !this.deps.network.online() ||
        !recordRestore || !journal.readRestoreIntents || !journal.completeRestoreIntent) return Promise.resolve();
    this.clearRestoreTimer();
    this.restoreFlight = (async () => {
      let failed = false;
      try {
        do {
          this.restoreAgain = false;
          const intents = await journal.readRestoreIntents!(this.id, this.verified ?? undefined);
          for (const intent of intents) {
            if (this.closed || this.paused || !this.deps.network.online()) return;
            if (intent.confirmedRevision === null) continue;
            const answer = await (intent.blockId === undefined ? recordRestore(intent.fromRevision, intent.confirmedRevision)
              : recordRestore(intent.fromRevision, intent.confirmedRevision, intent.blockId));
            if (answer === "retry") { failed = true; break; }
            if (this.closed || this.paused) return;
            // A final refusal ends the intent too: it holds no text of the work, and kept it would block the
            // later intents of this work and count as unsynced work at sign-out forever.
            await journal.completeRestoreIntent!(this.id, intent.segmentHash, intent.confirmedRevision);
            (answer === "recorded" ? this.recordedRestores : this.refusedRestores).set(intent.segmentHash, intent.confirmedRevision);
          }
        } while (this.restoreAgain && !failed);
      } catch { failed = true; }
      if (failed && !this.closed && !this.paused && this.deps.network.online()) {
        const set = this.deps.setTimer ?? ((run, ms) => setTimeout(run, ms));
        this.restoreTimer = set(() => { this.restoreTimer = null; void this.retryRestores(); }, this.restoreRetryMs);
        this.restoreRetryMs = Math.min(this.restoreRetryMs * 2, 30_000);
      } else if (!failed) this.restoreRetryMs = 1000;
    })().finally(() => {
      this.restoreFlight = null;
      // A receipt can arrive after the final scan but before this promise settles.
      if (this.restoreAgain && this.restoreTimer === null) void this.retryRestores();
    });
    return this.restoreFlight;
  }

  /** The current document at an acknowledged boundary, or the exact verified opening before the first edit. */
  async boundary(): Promise<EditBoundary | null> {
    if (this.ended || this.halted || this.unconfirmed()) return null;
    const generation = this.gen;
    const contents = await this.readJournal();
    const { meta, snapshot, pending } = contents;
    if (this.ended || this.halted || this.unconfirmed() || generation !== this.gen || pending.length ||
        !meta?.evidenceHead || !snapshot || meta.localSeq !== this.seq) return null;
    if (!this.syncedHere && (!this.work || this.work.currentRevision !== snapshot.revision ||
        this.work.headSegmentHash !== meta.evidenceHead.segmentHash ||
        decoder.decode(this.work.document) !== canonicalizeJcs(snapshot.document))) return null;
    if (snapshot.document.schemaVersion === 2) return null;
    return { document: snapshot.document, revision: snapshot.revision, segmentHash: meta.evidenceHead.segmentHash, localSeq: meta.localSeq };
  }

  /** Captures precisely one locally saved segment. A stopped/gapped recorder never produces a target. */
  async isolatedTarget(before: EditBoundary, document: SheetDocument): Promise<EditBoundary | null> {
    if (this.ended || this.halted || this.stopped || this.failure || this.saving || this.next || this.unsaved ||
        this.gen !== this.cleanGen || before.revision >= Number.MAX_SAFE_INTEGER) return null;
    const { meta, snapshot, pending } = await this.readJournal();
    if (!meta?.evidenceHead || !snapshot || meta.localSeq !== before.localSeq + 1 || meta.localSeq !== this.seq ||
        pending.length > 1 || canonicalizeJcs(snapshot.document) !== canonicalizeJcs(document)) return null;
    const row = pending[0]?.tx;
    const revision = before.revision + 1;
    if (row && (row.baseRevision !== before.revision || decoder.decode(row.document) !== canonicalizeJcs(document))) return null;
    if (!row && (!this.syncedHere || snapshot.revision !== revision)) return null;
    const segmentHash = row?.segmentHash ?? meta.evidenceHead.segmentHash;
    if (segmentHash === null || segmentHash === before.segmentHash) return null;
    return { document, revision, segmentHash, localSeq: meta.localSeq };
  }

  /** One editor change (`transaction` event); the caller gates it on its ready flag. Returns the source it recorded, if any. */
  record(transactions: readonly Transaction[], observation: SourceObservation = NO_OBSERVATION, at = Date.now()): EvidenceSource | null {
    if (!this.recorder || this.stopped || this.halted || this.closedBy) return null;
    if (!transactions.some((tr) => tr.docChanged)) return null;
    this.recorded += 1;
    // R-205: a paragraph put back is a segment of its own, so its revision holds exactly the text that came back.
    const paragraph = this.deps.journal.readRestoreIntents && this.deps.journal.completeRestoreIntent ? paragraphRestoreOf(transactions) : null;
    try {
      if (paragraph) this.recorder.sealSegment();
      const source = recordWithSource(this.recorder, transactions, observation, at);
      if (paragraph) {
        this.recorder.sealSegment();
        this.paragraphRestores.push(paragraph);
      }
      return source;
    } catch (error) {
      if (!(error instanceof CaptureError)) throw error;
      this.stopped = error.code;
      // DAN-699: the student learns of the stop now, not at the next save.
      this.emit();
      return null;
    }
  }

  edit(): void {
    this.gen += 1;
    this.emit();
  }

  /**
   * KR-V4-RESOLUTION (F4-EDI-R05-SRV): the author kept the text of this device
   * over a conflict ("mine"). `apply` puts it into the sheet as one recorded
   * change; the segment that carries that change is committed with a
   * resolution over `conflictBaseRevision`, the revision the text was written
   * on (`AdoptResult.keptOver`), so the replay shows why the text was replaced.
   * Marked only when the change was recorded and the revision is below the one
   * loaded; false when `apply` refused. `stepsNotReceived` (`KeptText`): that
   * segment is marked too, with its `interruption`, and sealed, so it holds nothing written after it.
   */
  keepLocal(conflictBaseRevision: number | undefined, apply: () => boolean, stepsNotReceived = false, interruption?: "offline"): boolean {
    const before = this.recorded;
    if (!apply()) return false;
    const base = this.loadedAt;
    if (stepsNotReceived && this.recorded > before && !this.stopped) {
      this.recorder?.sealSegment();
      this.stepsNotReceived = true;
      this.interruption = interruption;
    }
    if (this.recorded > before && base !== null && conflictBaseRevision !== undefined &&
        Number.isSafeInteger(conflictBaseRevision) && conflictBaseRevision >= 0 && conflictBaseRevision < base) {
      this.resolution = { kind: "keep_local", conflictBaseRevision };
    }
    return true;
  }

  propose(doc: SheetDocument): Promise<void> {
    if (!this.loaded) {
      if (this.halted) return Promise.resolve();
      throw new Error("EvidenceSession.propose() before a ready load()");
    }
    if (this.closedBy) return Promise.resolve();
    this.next = { doc, gen: this.gen, marks: this.recorded };
    this.startWrites();
    return this.flight ?? Promise.resolve();
  }

  /** No save, open or drain step in flight; a paused drain starts none. */
  async settled(): Promise<void> {
    while (this.flight || this.stepping || this.opening) {
      await (this.flight ?? this.stepping ?? this.opening);
    }
  }

  /** Local segment construction only; an isolated edit must not wait on a network request to close its boundary. */
  async locallySettled(): Promise<void> {
    while (this.flight) await this.flight;
  }

  /** Stops starting drain steps (sign-out dialog); saves still run. */
  pause(): void {
    this.paused = true;
    this.reconnectPending = false;
    this.clearTimer();
    this.clearRestoreTimer();
  }

  resume(): void {
    this.paused = false;
    this.startWrites();
    this.kick();
    void this.retryRestores();
  }

  /** The session ended: no timer, listener, recording, save or step from here. */
  close(): void {
    this.closed = true;
    this.halted = true;
    this.clearTimer();
    this.clearRestoreTimer();
    this.unlisten();
    this.unwatch();
    this.compute.close();
    this.commitListeners.clear();
  }

  /** Closed by `close()` or by a submission: nothing more is written. */
  private get ended(): boolean {
    return this.closed || this.closedBy !== null;
  }

  /** §4: terminal and not an error; the refused row stays in the journal untouched. */
  private closeBySubmission(): void {
    if (this.closedBy || this.closed) return;
    this.closedBy = "submission";
    this.next = null;
    this.clearTimer();
    // PERF-8: nothing more is saved, so the evidence worker ends now; work it still owes finishes on this thread.
    this.compute.close();
    this.emit();
  }

  private state(): SyncState {
    if (this.stored && STICKY.has(this.stored)) return this.stored;
    if (this.closedBy) return "LOCAL_DURABLE";
    if (this.failure) return "ERROR";
    if (this.gen !== this.cleanGen || this.next) return this.saving ? "SAVING_LOCAL" : "EDITING";
    if (this.stored === null) return "EDITING";
    // P2 (#476 c.6395903987): shown in memory only, never written to the journal,
    // and only while the step's request can still be answered (stepOffline).
    if (this.syncing && !this.stepOffline && this.deps.network.online()) return "SYNCING";
    // G3: SYNCED only from a receipt verified in this page session; a SYNCING
    // left in meta outside a step of this session is a send that never ended.
    if (this.stored === "SYNCING") return "LOCAL_DURABLE";
    return this.stored === "SYNCED" && !this.syncedHere ? "LOCAL_DURABLE" : this.stored;
  }

  private startWrites(): void {
    if (this.flight || this.halted || this.closedBy || this.adopting || !this.next) return;
    if (!this.stopped && this.profile === null) return; // O3 a: wait for a successful open
    let settle!: (written: Promise<void>) => void;
    this.flight = new Promise<void>((resolve) => { settle = resolve; });
    settle(this.writeQueued());
  }

  private async writeQueued(): Promise<void> {
    try {
      while (this.next && !this.halted && !this.closedBy && !this.adopting && (this.stopped || this.profile !== null)) {
        const candidate = this.next;
        this.next = null;
        await this.save(candidate);
      }
    } finally {
      this.flight = null;
      this.emit();
    }
  }

  private async save(candidate: Candidate): Promise<void> {
    this.saving = true;
    this.emit();
    try {
      const covers = this.stopped
        ? await this.saveUncovered(candidate.doc, this.stopped)
        : await this.saveCovered(candidate);
      if (covers && candidate.gen === this.gen && !this.next) this.cleanGen = candidate.gen;
      this.failure = null;
    } catch (error) {
      this.failure = failureOf(error);
      if (HALTING.has(this.failure)) this.halted = true;
      await this.refresh();
    } finally {
      this.saving = false;
      this.emit();
    }
  }

  /** True when the journal now holds exactly `candidate`'s text. */
  private async saveCovered(candidate: Candidate): Promise<boolean> {
    const { journal } = this.deps;
    const recorder = this.recorder!;
    recorder.close();
    let lastDocument: string | null = null;
    for (;;) {
      if (this.ended) return false;
      const contents = await this.readJournal();
      const { meta, snapshot } = contents;
      if (!meta?.evidenceHead || !snapshot || meta.localSeq !== this.seq) {
        throw Object.assign(new Error("journal moved"), { code: "stale_local_sequence" });
      }
      // P1 (#476 c.6395903987): a capture failure during this save takes nothing more.
      if (this.stopped) {
        this.unsaved = null;
        return this.saveUncovered(candidate.doc, this.stopped);
      }
      const tail = contents.pending.at(-1)?.tx;
      const head = tail ? { segmentHash: tail.segmentHash, lastSequenceTo: tail.sequenceTo } : meta.evidenceHead;
      let built = this.unsaved;
      if (built !== null && (built.segment.sequenceFrom !== head.lastSequenceTo + 1
        || built.segment.predecessorSegmentHash !== head.segmentHash)) {
        throw Object.assign(new Error("journal moved"), { code: "stale_local_sequence" });
      }
      if (built === null) {
        try {
          built = await recorder.takeSegment({
            documentId: this.id, sessionId: this.sessionId, segmentId: this.newId(),
            evidenceProfileId: this.profile!, sequenceFrom: head.lastSequenceTo + 1,
            predecessorSegmentHash: head.segmentHash,
          });
        } catch (error) {
          if (!(error instanceof CaptureError)) throw error;
          return this.saveUncovered(candidate.doc, error.code);
        }
      }
      if (built === null) {
        lastDocument ??= await this.compute.canonical(snapshot.document as unknown as JcsJsonValue);
        break;
      }
      const replayed = await this.compute.replay(snapshot.document as unknown as JcsJsonValue, built.segment);
      if (replayed !== built.segment.finalDocumentHash) {
        this.unsaved = null;
        return this.saveUncovered(candidate.doc, "unsupported_step");
      }
      // §4: the session may have closed (submission or close()) during the build or replay.
      if (this.ended) return false;
      // P1: a capture failure during the build or replay keeps the segment out of the chain.
      if (this.stopped) {
        this.unsaved = null;
        return this.saveUncovered(candidate.doc, this.stopped);
      }
      // The journal never takes a snapshot over the limit: stop evidence here
      // instead of keeping a segment that no retry can write.
      if (built.document.byteLength > MAX_DOCUMENT_SNAPSHOT_BYTES) {
        this.unsaved = null;
        return this.saveUncovered(candidate.doc, "too_large");
      }
      this.unsaved = built;
      // KR-V4-RESOLUTION: the first segment after `keepLocal` holds the kept text; it alone carries the resolution.
      const resolution = this.resolution;
      const restoreFromRevision = this.restoreFromRevision;
      const resolved = {
        ...built, offline: !this.deps.network.online(), ...(resolution === null ? {} : { resolution }),
        ...(this.stepsNotReceived ? { stepsNotReceived: true as const, ...(this.interruption && { interruption: this.interruption }) } : {}),
      };
      const paragraph = restoreFromRevision === null ? this.paragraphRestoredBy(built.document, snapshot) : null;
      const input = restoreFromRevision !== null ? { ...resolved, restoreFromRevision }
        : paragraph !== null ? { ...resolved, restoreFromRevision: paragraph.fromRevision, restoreBlockId: paragraph.blockId } : resolved;
      const result = this.verified
        ? await journal.saveSegment(this.id, input, this.now().toISOString(), this.seq, this.verified)
        : await journal.saveSegment(this.id, input, this.now().toISOString(), this.seq);
      this.unsaved = null;
      this.resolution = null;
      this.stepsNotReceived = false;
      this.interruption = undefined;
      this.restoreFromRevision = null;
      this.paragraphRestores = this.paragraphRestores.filter((restore) => restore !== paragraph);
      this.seq = result.localSeq;
      this.stored = result.meta.state;
      this.syncedHere = false;
      this.owed += 1;
      lastDocument = decoder.decode(built.document);
      this.retryOpen();
      this.kick();
    }
    // Nothing recorded since the proposal: the journal must now hold its exact
    // bytes, else a change escaped the recorder and the chain cannot cover it.
    if (candidate.marks !== this.recorded) return false;
    if (lastDocument !== (await this.compute.canonical(candidate.doc as unknown as JcsJsonValue))) return this.saveUncovered(candidate.doc, "gap");
    return true;
  }

  /** R-205: the paragraph put back by the segment that leads from `snapshot` to `document`, or null. */
  private paragraphRestoredBy(document: Uint8Array, snapshot: { revision: number; document: unknown }): ParagraphRestore | null {
    if (this.paragraphRestores.length === 0) return null;
    const ids = (doc: unknown) => new Set(((doc as { nodes?: { id?: string }[] }).nodes ?? []).map((node) => node.id));
    const before = ids(snapshot.document);
    const after = ids(JSON.parse(decoder.decode(document)));
    return this.paragraphRestores.find(({ fromRevision, blockId }) =>
      fromRevision <= snapshot.revision && after.has(blockId) && !before.has(blockId)) ?? null;
  }

  private async saveUncovered(doc: SheetDocument, reason: EvidenceStop): Promise<boolean> {
    // §4: nothing is written once the session closed.
    if (this.ended) return false;
    this.stopped = reason;
    this.restoreFromRevision = null;
    this.paragraphRestores = [];
    const meta = this.verified
      ? await this.deps.journal.saveUncovered(this.id, doc as VersionedDocument, reason, this.now().toISOString(), this.seq, this.verified)
      : await this.deps.journal.saveUncovered(this.id, doc as CanonicalDocument, reason, this.now().toISOString(), this.seq);
    this.seq = meta.localSeq;
    this.stored = meta.state;
    this.syncedHere = false;
    return true;
  }

  private kick(): void {
    if (this.stepping) {
      this.stepAgain = true;
      return;
    }
    if (!this.runner || this.halted || this.closedBy || this.paused || this.adopting || !this.deps.network.online()) return;
    this.clearTimer();
    this.stepAgain = false;
    this.stepping = this.stepLoop().finally(() => {
      this.stepping = null;
      if (this.stepAgain) this.kick();
    });
  }

  /** The network went while a step was in flight: say at once what the journal holds. */
  private leftOffline(): void {
    if (!this.syncing || this.stepOffline) return;
    this.stepOffline = true;
    this.emit();
  }

  private async stepLoop(): Promise<void> {
    while (this.runner && !this.halted && !this.closedBy && !this.paused && !this.adopting && this.deps.network.online()) {
      let result;
      this.stepOffline = false;
      this.syncing = this.owed > 0;
      if (this.syncing) this.emit();
      try {
        result = await this.runner.step(this.id);
      } catch {
        this.syncing = false;
        this.unansweredId = undefined;
        await this.refresh();
        return;
      }
      this.syncing = false;
      if (result.kind !== "waiting") this.unansweredId = result.kind === "sent" ? result.unansweredId : undefined;
      this.manualOnly = result.kind === "needs_retry";
      if (result.kind === "sent" && result.state === "SYNCED") this.syncedHere = true;
      if (result.kind === "sent" && result.acceptedAt !== undefined) this.confirmedAt = result.acceptedAt;
      const contents = await this.refresh();
      if (result.kind === "sent" && result.ackedRevision !== null && contents) {
        const segmentHash = contents.meta?.evidenceHead?.segmentHash;
        if (segmentHash) for (const listener of [...this.commitListeners]) {
          try { listener({ revision: result.ackedRevision, segmentHash }); } catch { /* Observers never affect saving. */ }
        }
        this.confirm(result.ackedRevision, contents);
        void this.retryRestores();
      }
      if (result.kind === "sent" && contents && contents.pending.length > 0) continue;
      if (result.kind === "waiting" && !this.closed && !this.closedBy) {
        const set = this.deps.setTimer ?? ((run, ms) => setTimeout(run, ms));
        this.timer = set(() => { this.timer = null; this.kick(); }, Math.max(0, result.notBefore - this.clock()));
      }
      return;
    }
  }

  /** PM1-R01: reports `revision` only when nothing is owed and the journal's document is based on it. */
  private confirm(revision: number, contents: Contents): void {
    const { snapshot, pending } = contents;
    if (pending.length > 0 || !snapshot || snapshot.revision !== revision || this.closedBy || this.stopped) return;
    for (const listener of [...this.confirmedListeners]) {
      try {
        listener({ revision, document: snapshot.document });
      } catch {
        // A listener's failure never reaches the saving of the text.
      }
    }
  }

  private async refresh(): Promise<Contents | null> {
    this.waitingSeq = null;
    try {
      const contents = await this.readJournal();
      if (contents.meta) {
        // Tie the displayed reason to the held transaction and our exact snapshot.
        const held = contents.meta.awaitingReceipt;
        if (held && held.clientTransactionId === this.unansweredId && contents.snapshot && contents.meta.localSeq === this.seq &&
            contents.pending.some(row => row.localSeq === held.localSeq && row.tx.clientTransactionId === this.unansweredId)) {
          this.waitingSeq = this.seq;
        }
        this.stored = contents.meta.state;
        this.refused = contents.meta.refusedLocalSeq !== undefined;
        this.owed = contents.pending.length;
        if (STICKY.has(contents.meta.state)) this.halted = true;
      }
      this.emit();
      return contents;
    } catch {
      return null;
    }
  }

  /**
   * Opens again while the work is unknown (§2 t. 4): on `online` and after
   * each saved segment. Never while paused (the sign-out dialog) or ended
   * (F-154): `resume()` leaves it to the next `online` or saved segment.
   */
  private retryOpen(): void {
    if (this.work || this.opening || this.paused || this.ended || !this.deps.network.online()) return;
    let unavailable = false;
    this.opening = this.openSafely().then(async (opened) => {
      unavailable = opened.status === "unavailable";
      if (opened.status !== "opened" || this.closed) return;
      // PIL-K-V3-BEZ-MREZE: a v3 work opened from its stored opening is
      // verified again against the server's answer, which takes its place.
      const fresh = this.deps.schemaVersion !== undefined ? await verifiedAs(this.deps.schemaVersion, this.id, opened.work).catch(() => null) : null;
      if (this.closed || this.work) return;
      if (opened.work.documentId !== this.id || (this.deps.schemaVersion !== undefined && !fresh)) {
        this.failure = "unavailable";
        this.halted = true;
        return;
      }
      if (fresh) this.verified = fresh;
      this.work = opened.work;
      void this.retryRestores();
      if (opened.work.submitted) {
        // O2 also when the first open could not be reached (Codex #818
        // r4380722769): close as `load()` does, before any runner exists.
        this.closeBySubmission();
        return;
      }
      this.profile = opened.work.evidenceProfileId;
      if (fresh) await this.recoverOpened(opened.work, fresh);
      if (this.closed) return;
      this.runner = fresh ? this.deps.createRunner(opened.work, fresh) : this.deps.createRunner(opened.work);
      this.startWrites();
      this.kick();
    }).finally(() => {
      this.opening = null;
      const retry = unavailable && this.reconnectPending;
      this.reconnectPending = false;
      if (retry) this.retryOpen();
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

  /**
   * Rows an older editor queued in a form the server refuses for good (`rewriteQueuedSegments`), written in the form it
   * takes, before any of them is sent again. Only rows behind the head `opened` names, so none the server accepted, and
   * nothing for a submitted or sticky record. True when the journal changed; otherwise every row is as it was.
   */
  private async recoverQueued(contents: Contents, opened: OpenedWork, work: VerifiedWorkOpening | null): Promise<boolean> {
    const { journal } = this.deps;
    const { meta, pending } = contents;
    if (!journal.replaceQueuedSegments || !meta || opened.submitted || STICKY.has(meta.state) ||
        (work?.schemaVersion !== 4 && work?.schemaVersion !== 5) || work.documentKind !== undefined) return false;
    const from = pending.findIndex((_, i) => (i === 0 ? meta.evidenceHead?.segmentHash : pending[i - 1]!.tx.segmentHash) === opened.headSegmentHash);
    if (from < 0) return false;
    const rewritten = await rewriteQueuedSegments(
      pending.slice(from).map(({ tx }) => tx), work.document as unknown as JcsJsonValue, work.schemaVersion, this.deps.pause,
    );
    if (!rewritten || this.closed) return false;
    try {
      this.seq = (await journal.replaceQueuedSegments(this.id, rewritten, meta.localSeq, work)).localSeq;
      return true;
    } catch {
      return false;
    }
  }

  /**
   * `recoverQueued` for a work opened after it was loaded without a network. No save runs meanwhile; a text proposed
   * then is saved right after. Not over a segment whose save failed (it is chained to the old rows) and not when
   * another tab wrote: this session's sheet is then not the journal's text.
   */
  private async recoverOpened(opened: OpenedWork, work: VerifiedWorkOpening): Promise<void> {
    if (this.adopting) return;
    this.adopting = true;
    try {
      while (this.flight) await this.flight;
      if (this.closed || this.halted || this.unsaved) return;
      const contents = await this.readJournal();
      if (contents.meta?.localSeq === this.seq && await this.recoverQueued(contents, opened, work)) await this.refresh();
    } catch {
      // Unread: the rows stay as they are, and the next step says what the journal holds.
    } finally {
      this.adopting = false;
    }
  }

  /** The stored verified opening of this v3 (or v4) work (`readVerifiedWork`), or null; never a throw. */
  private async storedAs(version: 3 | 4 | 5): Promise<VerifiedWorkOpening | null> {
    try {
      const stored = await this.deps.journal.readVerifiedWork?.(this.id);
      return stored?.schemaVersion === version ? stored : null;
    } catch {
      return null;
    }
  }

  /** The journal's contents; a v3 work's only under its verified opening. */
  private readJournal(): Promise<Contents> {
    return this.verified ? this.deps.journal.readEvidence(this.id, this.verified) : this.deps.journal.readEvidence(this.id);
  }

  /**
   * PIL-K-V3-OPORAVAK: leaves CONFLICT or RECOVERY_REQUIRED (or a stopped
   * record that owes nothing) the one way the journal allows, by taking the
   * server's version and keeping the local text as a copy (3d-2b,
   * `adoptServerEvidence`). The server's version is asked for now: a v1
   * session hands it over as before, a v3 session only once it is verified
   * again as this v3 work (`verifiedAs`), since the server's revision moved
   * past the one verified at load. `confirmed` is the author's word. With
   * `only`, a server that holds another revision by now is refused and nothing
   * is written (ED-POB-16: the version kept by name is the one replaced).
   * `keep` is the text of this device the author keeps over it; the journal
   * holds it with the take until it is in the work (`keptText`).
   */
  async adoptServer(confirmed: boolean, only?: number, keep?: SheetDocument, decided?: "undelivered"): Promise<AdoptResult> {
    const { journal } = this.deps;
    if (this.closed || this.adopting || !journal.adoptServerEvidence) return { kind: "unavailable" };
    // Review c.7099383404: a write the take overtook would fail on the sequence
    // and its text would be neither in the snapshot nor in the copy, so no
    // write or drain step starts from here until the journal answered.
    this.adopting = true;
    this.clearTimer();
    // Review c.7099657848: only a record stopped at entry, in a session that
    // still writes, keeps a late text without evidence; a halted session
    // (CONFLICT, RECOVERY_REQUIRED) writes none and its held text is stale.
    const keepsLate = (this.stopped !== null || decided === "undelivered") && !this.halted;
    let result: AdoptResult = { kind: "unavailable" };
    try {
      // Nothing is written before the server has answered, and writing waits meanwhile: past the limit the author decides again.
      const opened = await withinHoldLimit(async () => { await this.settled(); return this.openSafely(); }, null, SERVER_ANSWER_LIMIT_MS);
      if (opened === null) return result;
      if (!this.closed && opened.status === "unauthenticated") return (result = { kind: "signed-out" });
      if (this.closed || opened.status !== "opened" || opened.work.documentId !== this.id) return result;
      if (only !== undefined && opened.work.currentRevision !== only) return (result = { kind: "refused", code: "other_revision" });
      let fresh: VerifiedWorkOpening | null = null;
      if (this.deps.schemaVersion !== undefined) {
        try {
          fresh = await verifiedAs(this.deps.schemaVersion, this.id, opened.work);
        } catch {
          fresh = null;
        }
        if (!fresh) return result;
      }
      if (this.closed) return result;
      if (keepsLate && decided === "undelivered") {
        // The copy holds the last words too: a text proposed meanwhile is written before the take, and an edit not
        // proposed yet makes the author decide again.
        while (this.next && !this.ended && !this.halted) {
          const waiting: Candidate = this.next;
          this.next = null;
          await this.save(waiting);
        }
        if (this.closed) return result;
        if (this.gen !== this.cleanGen) return (result = { kind: "refused", code: "pending_write" });
      }
      // A text proposed meanwhile is written first (in `finally`); the author decides again.
      if (keepsLate && (this.flight || this.next || this.unsaved)) return (result = { kind: "refused", code: "pending_write" });
      const decidedAt = this.now().toISOString();
      let meta: SyncMeta;
      let keptOver: number | undefined;
      try {
        // KR-V4-RESOLUTION: in CONFLICT the local text was written on the snapshot's revision. Read under the same
        // sequence the take expects, so a write between the two fails the take (stale_local_sequence).
        const before = await this.readJournal();
        if ((before.meta?.state === "CONFLICT" || decided === "undelivered") && before.meta && before.meta.localSeq === this.seq && before.snapshot !== null &&
            before.snapshot.revision < opened.work.currentRevision) {
          keptOver = before.snapshot.revision;
        }
        meta = decided === "undelivered"
          ? await journal.adoptServerEvidence(this.id, opened.work, confirmed, decidedAt, this.seq, fresh ?? undefined,
            keep && { document: keep as VersionedDocument, ...(keptOver === undefined ? {} : { over: keptOver }) }, "refused")
          : keep
          ? await journal.adoptServerEvidence(this.id, opened.work, confirmed, decidedAt, this.seq, fresh ?? undefined,
            { document: keep as VersionedDocument, ...(keptOver === undefined ? {} : { over: keptOver }) })
          : fresh
          ? await journal.adoptServerEvidence(this.id, opened.work, confirmed, decidedAt, this.seq, fresh)
          : await journal.adoptServerEvidence(this.id, opened.work, confirmed, decidedAt, this.seq);
      } catch (error) {
        const code = (error as { code?: unknown } | null)?.code;
        return (result = { kind: "refused", code: typeof code === "string" ? code : "unknown" });
      }
      result = keptOver === undefined ? { kind: "adopted", meta } : { kind: "adopted", meta, keptOver };
      this.seq = meta.localSeq;
      this.stored = meta.state;
      this.syncedHere = false;
      // A text proposed while the journal took the server's version stays on
      // this device over it, without evidence, as text written after a stop.
      const late = this.next as Candidate | null; // set meanwhile by `propose`
      this.next = null;
      if (late && keepsLate && !this.closed) {
        try {
          await this.saveUncovered(late.doc, this.stopped ?? "gap");
        } catch (error) {
          this.failure = failureOf(error);
        }
      }
      // Nothing more is written by this session: a new one loads the server's version.
      this.close();
      return result;
    } finally {
      this.adopting = false;
      if (result.kind !== "adopted") {
        this.startWrites();
        this.kick();
      }
      this.emit();
    }
  }

  /**
   * F4-EDI-R05: the server's version of the work, for the difference the
   * author sees before choosing a way out of a sticky state. Read only: the
   * answer is asked for now, a v3 work only once it is verified again as this
   * v3 work, and nothing is written. Null when there is no answer, it is
   * another work's, it cannot be verified, or its document is not valid.
   */
  async serverVersion(): Promise<SheetDocument | null> {
    const read = await this.readServerVersion();
    return read.kind === "version" ? read.doc : null;
  }

  /**
   * ED-86 (review of web#1380): `serverVersion` with the reason when there is
   * none, so an ended sign-in is told apart from a server that does not answer.
   * Read only, as `serverVersion`.
   */
  async readServerVersion(): Promise<ServerVersionRead> {
    if (this.closed) return { kind: "none" };
    try {
      const opened = await withinHoldLimit(() => this.openSafely(), null, SERVER_ANSWER_LIMIT_MS);
      if (this.closed || opened === null) return { kind: "none" };
      if (opened.status === "unauthenticated") return { kind: "signed-out" };
      if (opened.status !== "opened" || opened.work.documentId !== this.id) return { kind: "none" };
      if (this.deps.schemaVersion !== undefined && !(await verifiedAs(this.deps.schemaVersion, this.id, opened.work))) return { kind: "none" };
      const parsed: unknown = JSON.parse(new TextDecoder().decode(opened.work.document));
      const valid = this.deps.schemaVersion !== undefined ? validAs(this.deps.schemaVersion, parsed) : validateDocument(parsed);
      return valid.ok ? { kind: "version", doc: valid.doc, revision: opened.work.currentRevision } : { kind: "none" };
    } catch {
      return { kind: "none" };
    }
  }

  /** The work is submitted: closed by its submission here, or the server said so when it opened. */
  private get submitted(): boolean {
    return this.closedBy === "submission" || this.work?.submitted === true;
  }

  /**
   * The copies `adoptServer` kept, newest first, read as the session reads
   * its journal: a v3 session's only under its verified opening. Null when
   * they cannot be read (no verified v3 opening, a journal error). A kept text
   * the submitted document already is, whatever way it got there, is not told
   * as `unreceived` (OPORAVAK-SLANJA).
   */
  async salvage(): Promise<SalvageCopy<VersionedDocument>[] | null> {
    const { journal } = this.deps;
    if (!journal.readSalvage || (this.deps.schemaVersion !== undefined && !this.verified)) return null;
    try {
      const copies = await journal.readSalvage(this.id, this.verified ?? undefined, this.submitted);
      const submitted = this.work?.submitted ? contentOf(JSON.parse(new TextDecoder().decode(this.work.document))) : null;
      return submitted === null ? copies : copies.map(({ unreceived, ...copy }) =>
        unreceived === undefined || contentOf(unreceived) === submitted ? copy : { ...copy, unreceived });
    } catch {
      return null;
    }
  }

  /** The rows this journal holds for the document, read as the session reads them (sign-out dialog). */
  async heldRows(): Promise<number> {
    const pending = (await this.readJournal()).pending.length;
    const restores = await this.deps.journal.readRestoreIntents?.(this.id, this.verified ?? undefined) ?? [];
    return pending + restores.filter((intent) => intent.confirmedRevision !== null).length;
  }

  private haltLoad(failure: SaverFailure, result: LoadResult<SheetDocument> = { kind: "unavailable" }): LoadResult<SheetDocument> {
    this.halted = true;
    this.failure = failure;
    this.emit();
    return result;
  }

  private clearTimer(): void {
    if (this.timer === null) return;
    (this.deps.clearTimer ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>)))(this.timer);
    this.timer = null;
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

/**
 * PIL-K-SPREMANJE-V3: the open answer verified as a v3 work, or null. A
 * later revision needs the server's revision zero hash (work-opening.ts); an
 * answer for any other version is never taken into a v3 session.
 * KR-V4-WEB: the same for a v4 session: only an answer the server confirmed
 * as v4 (`openedWorkFrom`), verified with the v4 revision zero as its proof.
 */
async function verifiedAs(version: 3 | 4 | 5, documentId: string, work: OpenedWork): Promise<VerifiedWorkOpening | null> {
  if (work.schemaVersion !== version) return null;
  const proof = work.revisionZeroHash === undefined ? undefined : { documentId, sha256: work.revisionZeroHash };
  const verified = await verifyWorkOpening(documentId, work, proof);
  return verified?.schemaVersion === version ? verified : null;
}

/**
 * A newer page added a field or a node to the same version: the answer is for this work, its bytes give its hash,
 * and only this page's schema refuses them. Any other refusal is not put down to an old page.
 */
async function fromNewerPage(version: 3 | 4 | 5, documentId: string, work: OpenedWork): Promise<boolean> {
  if (work.documentId !== documentId || work.schemaVersion !== version) return false;
  try {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(work.document)));
    if ([...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("") !== work.documentHash) return false;
    return !validAs(version, JSON.parse(new TextDecoder().decode(work.document))).ok;
  } catch {
    return false;
  }
}

/** A stored snapshot of the session's version, or the refusal `validateDocument` would give for any other. */
function validAs(version: 3 | 4 | 5 | 1 | 2, document: unknown): { ok: true; doc: CanonicalDocumentV3 | CanonicalDocumentV4 | CanonicalDocumentV5 } | { ok: false } {
  if (version === 5) {
    const v5 = validateDocumentV5(document);
    return v5.ok ? { ok: true, doc: v5.doc } : { ok: false };
  }
  if (version === 4) {
    const v4 = validateDocumentV4(document);
    return v4.ok ? { ok: true, doc: v4.doc } : { ok: false };
  }
  if (version !== 3) return { ok: false };
  const valid = validateVersionedDocument(document);
  return valid.ok && valid.doc.schemaVersion === 3 ? { ok: true, doc: valid.doc } : { ok: false };
}
