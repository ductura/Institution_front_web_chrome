/**
 * Atomic IndexedDB groundwork for Ductus F-3 (DAN-90).
 * Stores canonical snapshots, owed transactions, sequence and sync state in
 * ONE readwrite transaction. Local durability never means server SYNCED.
 *
 * The caller supplies a stable SHA-256 hex digest of the authenticated
 * principal (not an email, access token or other identifying raw value).
 * No editor, network, receipt verifier or recovery integration here: the
 * send bookkeeping (`beginSend`, `recordAnswer`) trusts only what
 * `outcomeToEvents` has already verified (`ackedRevision`).
 *
 * Contract for the auth flow (F-5); nothing here calls it yet:
 * - Sign-in, before anything reads or saves: construct the journal for the
 *   authenticated principal and call hasPendingLogout(). If true, an earlier
 *   logout was interrupted: call destroyForLogout() to finish it, then
 *   construct a NEW instance, which is an empty journal. No work is lost by
 *   this: the fence is only written when nothing is unsynced, and nothing
 *   can be saved behind it.
 * - Sign-out: call destroyForLogout() and end the session only once it has
 *   resolved. `unsynced_work` blocks the logout; `logout_blocked` and other
 *   failures leave the fence in place and the call may be repeated.
 * - Account switch: sign-out of the previous principal as above, then
 *   sign-in of the next one as above.
 * An instance is spent once a logout was started on it or its database was
 * deleted under it: every call then rejects with `logout_in_progress` (which
 * therefore also covers site data cleared or evicted under an open journal).
 * Not detectable here, so F-5 must coordinate tabs: an instance that never
 * opened the database creates it on first use, even right after a logout.
 */
import { protectJournal, reveal } from "./sealed-rows";
import { beforeJournalLocks } from "./session-key";
import Dexie, { type DexieOptions, type Table, type Transaction } from "dexie";
import { validateDocument, validateDocumentV4, validateDocumentV5, validateVersionedDocument, type CanonicalDocument, type DocumentTransaction, type VersionedDocument } from "../document/document";
import { verifyDocumentSnapshot, verifyDocumentSnapshotV4, verifyDocumentSnapshotV5, verifyVersionedDocumentSnapshot } from "../document/document/snapshot";
import { verifyCanonicalEvidencePayloadV2 } from "../document/forensics/evidence-chain-v2";
import { isEvidenceProfileIdV2 } from "../document/forensics/evidence-segment-v2";
import { commitRequestFromTransaction } from "../serverSync/contract";
import { REVISION_ZERO_SHA256, REVISION_ZERO_V2_SHA256, REVISION_ZERO_V3_SHA256, REVISION_ZERO_V4_SHA256, REVISION_ZERO_V5_SHA256 } from "../document/document/revision-zero";
import { matchesWorkSchema, verifyWorkOpening, type VerifiedWorkOpening } from "../serverSync/work-opening";
import { verifySlidesSnapshot } from "../slides/json";
import { SLIDES_REVISION_ZERO_SHA256 } from "../slides/model";
import { validateSlidesDocument } from "../slides/validate";
import { SHEET_REVISION_ZERO_SHA256, verifySheetSnapshot } from "../sheet/steps";
import { validateSheetDocument } from "../sheet/validate";
import type {
  EvidenceOpening, EvidenceSegmentInput, EvidenceSegmentTransaction, EvidenceStop, EvidenceTiming,
  JournalContents, JournalSnapshot, KeptText, PendingTransaction, QueuedTransaction, SalvageCopy, ServerWait, SyncMeta,
  RestoreIntent, StoredWorkOpening,
} from "../sync/journal-types";
import {
  ackedRevision, adoptDiscardsNewerRows, awaitingReceiptFor, isDiverged, isEvidenceResolution, nextAwaitingReceipt,
  type AwaitingReceipt, type DrainOutcome, type QueuedRow,
} from "../sync/drain";
import { SYNC_STATES, syncReducer, type SyncState } from "../sync/states";

import { sha256WebCrypto } from "../document/forensics/crypto";
import { canonicalizeJcs, type JcsJsonValue } from "../document/forensics/jcs";
import {
  changesOf, coveredMeta, deleteUnsentRows, isUnsentWork, keepReturned, putUnsentRows, readUnsentRows, returnedCopies, settledMeta,
  UNSENT_SCOPE, UNSENT_STORES, unsentWorksHeld, wordsOf, type ReturnedCopy, type UnsentOpened, type UnsentSince, type UnsentWork, type UnsentWrite,
} from "./unsent-rows";

export type JournalErrorCode =
  | "invalid_input" | "incomplete_store" | "sticky_state"
  | "duplicate_transaction" | "sequence_exhausted" | "stale_local_sequence"
  | "unsynced_work" | "logout_in_progress" | "logout_blocked"
  | "not_queued" | "held_elsewhere" | "unconfirmed_sync"
  | "queue_not_empty" | "chain_broken" | "mixed_queue" | "evidence_stopped"
  | "not_in_recovery" | "confirmation_required";

export class JournalError extends Error {
  constructor(readonly code: JournalErrorCode) {
    super(`Journal operation rejected: ${code}`);
    this.name = "JournalError";
  }
}

export type LocalSaveResult<T extends QueuedTransaction = DocumentTransaction, TDocument extends VersionedDocument = CanonicalDocument> = {
  localSeq: number;
  snapshot: JournalSnapshot<TDocument>;
  pending: PendingTransaction<T>;
  meta: SyncMeta;
};

/** What `recordAnswer` left in the journal. */
export type AnswerResult<T extends QueuedTransaction = DocumentTransaction> = {
  meta: SyncMeta;
  /** Rows still owed after the answer, ascending by `localSeq`. */
  pending: PendingTransaction<T>[];
  /** The verified revision the answer acknowledged, or null. */
  ackedRevision: number | null;
};

/** States an answer may record; EDITING and SAVING_LOCAL belong to the editor. */
const ANSWER_STATES: ReadonlySet<SyncState> = new Set<SyncState>([
  "LOCAL_DURABLE", "SYNCING", "SYNCED", "CONFLICT", "ERROR", "RECOVERY_REQUIRED",
]);
/** Answers in which the server read the row and refused it for good. */
const FINAL_REFUSALS: ReadonlySet<unknown> = new Set([
  "too_large", "not_found", "invalid_document", "invalid_client_transaction_id",
]);

type JournalControl = { key: "logout"; state: "closing" };

export type PreparedSubmissionDiscard = {
  count: number;
  discard: (current: () => boolean) => Promise<void>;
};

/**
 * The tables of `tx` itself. Dexie follows a transaction through native `await` by counting steps, and loses it when a read
 * of the page starts in the same moment and the callback awaited a helper; `this.db.x` then writes in a transaction of its
 * own, and a write that must be whole is torn. A callback that awaits a helper therefore takes its tables from here.
 */
const rows = (tx: Transaction) => tx as Transaction & Pick<JournalDatabase, "snapshots" | "pending" | "meta" | "control" | "timings" | "salvage" | "works" | "restoreIntents">;

class JournalDatabase extends Dexie {
  snapshots!: Table<JournalSnapshot<VersionedDocument>, string>;
  pending!: Table<QueuedRow, [string, number]>;
  meta!: Table<SyncMeta, string>;
  control!: Table<JournalControl, string>;
  timings!: Table<EvidenceTiming, string>;
  salvage!: Table<Omit<SalvageCopy<VersionedDocument>, "id"> & { id?: number }, number>;
  works!: Table<StoredOpening, string>;
  restoreIntents!: Table<RestoreIntent, [string, string]>;
  /** Set once ANOTHER connection deletes this database (logout elsewhere). */
  deletedElsewhere = false;
  private everOpened = false;

  constructor(name: string, options?: DexieOptions) {
    super(name, options);
    // Dexie's default `versionchange` handler closes a stale connection but
    // leaves auto-open on, so the next write in that tab would silently
    // RE-CREATE the database another tab just deleted for logout: empty,
    // without the fence. For a deletion this handler closes with auto-open
    // disabled and returns false, which stops Dexie's default from running
    // (the newest subscriber runs first). An upgrade keeps the default.
    this.on("versionchange", (event) => {
      if ((event.newVersion ?? 0) > 0) return undefined; // newVersion is null on delete
      this.deletedElsewhere = true;
      this.close();
      return false;
    });
    // Dexie also closes a connection WITHOUT `versionchange` and with
    // auto-open left on: on a persisted `pagehide` (bfcache) and when the
    // browser closes the connection. If the database is deleted meanwhile,
    // the next call would re-create it. `populate` runs only inside the
    // transaction that creates the database, so an instance that has opened
    // it before aborts that transaction: nothing is created.
    this.on("ready", () => { this.everOpened = true; }, true);
    this.on("populate", () => {
      if (!this.everOpened) return;
      this.deletedElsewhere = true;
      throw new JournalError("logout_in_progress");
    });
    this.version(1).stores({
      snapshots: "documentId",
      pending: "[documentId+localSeq],documentId",
      meta: "documentId",
    });
    // Non-destructive upgrade: version 1 documents and their owed transactions
    // survive. A logout fence is durable until deletion completes.
    this.version(2).stores({ control: "key" });
    // F-8 3d-2a: the time of each step, local only, deleted with the database.
    this.version(3).stores({ timings: "segmentHash,documentId" });
    // F-8 3d-2b: local text kept when the author took the server's version.
    this.version(4).stores({ salvage: "++id,documentId" });
    // PIL-K-V3-BEZ-MREZE: the verified opening of a work, beside its record.
    // Additive: every row of version 4 stays as it was, and a record without
    // an opening opens as before (only with the server's answer, for v3).
    this.version(5).stores({ works: "documentId" });
    // Restore labels share the segment's durable transaction and the existing owner/logout scope.
    // Additive: old records, queued evidence, openings and salvage copies are untouched.
    this.version(6).stores({ restoreIntents: "[documentId+segmentHash],documentId" });
    // IP-5: a work several people write at once. Additive, and safe under an app of version 6 (`unsent-rows.ts`).
    this.version(7).stores(UNSENT_STORES);
    if (!options?.indexedDB) protectJournal(this, name.slice("ductus-journal-v1-".length));
  }
}

function validDocumentId(raw: unknown): raw is string {
  return typeof raw === "string" && raw.length > 0 &&
    raw.length <= 128 && raw.trim() !== "";
}

function validSeq(raw: unknown, min = 0): raw is number {
  return typeof raw === "number" && Number.isSafeInteger(raw) && raw >= min;
}

function validSent(documentId: string, sent: QueuedRow): boolean {
  return sent?.documentId === documentId && validSeq(sent.localSeq, 1) &&
    typeof sent.tx?.clientTransactionId === "string" && sent.tx.clientTransactionId.trim() !== "";
}

function sameRow(a: QueuedRow | AwaitingReceipt, sent: QueuedRow): boolean {
  const txid = "tx" in a ? a.tx?.clientTransactionId : a.clientTransactionId;
  return a.documentId === sent.documentId && a.localSeq === sent.localSeq &&
    txid === sent.tx.clientTransactionId;
}

/** WEB-429-SYNC: the drain runner's wait as a plain record, or null for anything else. */
function storedWait(wait: ServerWait | undefined): ServerWait | null {
  return wait !== undefined && Number.isFinite(wait.notBefore) &&
    Number.isSafeInteger(wait.attempts) && wait.attempts >= 1
    ? { notBefore: wait.notBefore, attempts: wait.attempts }
    : null;
}

function sticky(state: SyncState | undefined): boolean {
  return state === "CONFLICT" || state === "RECOVERY_REQUIRED";
}

/**
 * The store holds a document consistently: meta and snapshot together, a
 * known state, and rows of this document within the sequence high-water mark.
 */
function assertConsistent(
  documentId: string, prior: SyncMeta | undefined,
  snapshotOrCount: JournalSnapshot<VersionedDocument> | undefined | number,
  rows: readonly QueuedRow[],
): void {
  // The key count is 0 or 1. This check needs only presence, never the text.
  const hasSnapshot = Boolean(snapshotOrCount);
  if ((!prior && (hasSnapshot || rows.length > 0)) ||
      (prior && (!hasSnapshot ||
        !validSeq(prior.localSeq) ||
        !(SYNC_STATES as readonly string[]).includes(prior.state)))) {
    throw new JournalError("incomplete_store");
  }
  const high = prior?.localSeq ?? 0;
  if (rows.some((row) =>
    row.documentId !== documentId || !validSeq(row.localSeq, 1) ||
    row.localSeq > high || typeof row.tx?.clientTransactionId !== "string"
  )) {
    throw new JournalError("incomplete_store");
  }
}

function canonicalUtc(raw: unknown): raw is string {
  if (typeof raw !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(raw)) return false;
  const n = Date.parse(raw);
  return Number.isFinite(n) && new Date(n).toISOString() === raw;
}

function canonicalTx(documentId: string, input: DocumentTransaction): DocumentTransaction {
  try {
    const request = commitRequestFromTransaction(documentId, input);
    const checked = validateDocument(input?.document);
    if (!request || !checked.ok || !canonicalUtc(input.createdAt)) {
      throw new JournalError("invalid_input");
    }
    // Only persist fields known by the canonical transaction model.
    return {
      kind: "REPLACE_DOCUMENT",
      clientTransactionId: input.clientTransactionId,
      baseRevision: input.baseRevision,
      document: checked.doc,
      createdAt: input.createdAt,
    };
  } catch {
    throw new JournalError("invalid_input");
  }
}

/**
 * WEB-V13-DNEVNIK-SINKRONIZACIJA: the stored opening with the kind of the work.
 * `documentKind` is "slides" for a slides work and absent for text, so every
 * record made before is read as text. (The shared row type in
 * sync/journal-types.ts is unchanged: it belongs to another lane.)
 */
type StoredOpening = StoredWorkOpening & { documentKind?: "slides" | "spreadsheet" };

/** Whether a stored or verified document is a slides document (a text document has no such key). */
const isSlidesDocument = (document: unknown): boolean =>
  typeof document === "object" && document !== null && (document as { documentKind?: unknown }).documentKind === "slides";

/** WEB-V14-SHEET-JOURNAL: whether a stored or verified document is a spreadsheet document (`kind: "spreadsheet"`). */
const isSheetDocument = (document: unknown): boolean =>
  typeof document === "object" && document !== null && (document as { kind?: unknown }).kind === "spreadsheet";

/**
 * The one reader of snapshot bytes for a work: slides under a slides opening,
 * versioned text under any other verified opening, and v1 text without one.
 * What a reader does not take is refused, so a slides snapshot never reads as
 * text and a text snapshot never reads as slides.
 */
function snapshotVerifierFor(work?: VerifiedWorkOpening) {
  if (work?.documentKind === "slides") {
    return async (bytes: Uint8Array) => {
      const checked = await verifySlidesSnapshot(bytes);
      return checked.ok
        ? { ok: true as const, sha256: checked.sha256, document: checked.document as unknown as VersionedDocument }
        : { ok: false as const };
    };
  }
  if (work?.documentKind === "spreadsheet") {
    return async (bytes: Uint8Array) => {
      const checked = await verifySheetSnapshot(bytes);
      return checked.ok
        ? { ok: true as const, sha256: checked.sha256, document: checked.document as unknown as VersionedDocument }
        : { ok: false as const };
    };
  }
  // KR-V4-WEB: a v4 work's snapshots by the v4 reader alone; every other text work's reader refuses v4.
  // ED-OGL-POPISI: a v5 work's snapshots by the v5 reader alone, in the same way.
  if (work?.schemaVersion === 4 || work?.schemaVersion === 5) {
    const read = work.schemaVersion === 5 ? verifyDocumentSnapshotV5 : verifyDocumentSnapshotV4;
    return async (bytes: Uint8Array) => {
      const checked = await read(bytes);
      return checked.ok
        ? { ok: true as const, sha256: checked.sha256, document: checked.document as unknown as VersionedDocument }
        : { ok: false as const };
    };
  }
  return work ? verifyVersionedDocumentSnapshot : verifyDocumentSnapshot;
}

const SHA256_HEX = /^[0-9a-f]{64}$/;
const isSegmentRow = (row: QueuedRow) => row.tx?.kind === "EVIDENCE_SEGMENT";

/**
 * R-143: whether every step dropped with `pending`, and every earlier one behind a mark, was recorded offline. A marked
 * row holds only a kept text, so its own mark speaks for it. A stopped recorder is another cause, and no row proves nothing.
 */
function droppedOffline(prior: SyncMeta, pending: readonly QueuedRow[]): boolean {
  if (prior.evidenceStopped !== undefined || (pending.length === 0 && prior.stepsNotReceived !== true)) return false;
  return (prior.stepsNotReceived !== true || prior.interruption === "offline") && pending.every(({ tx, offline }) =>
    tx.kind === "EVIDENCE_SEGMENT" && (tx.stepsNotReceived === true ? tx.interruption === "offline" : offline === true));
}

function wellFormedRestore(documentId: string, intent: RestoreIntent | undefined): intent is RestoreIntent {
  return intent !== null && intent !== undefined && typeof intent === "object" &&
    Object.keys(intent).length === 4 && intent.documentId === documentId &&
    typeof intent.segmentHash === "string" && SHA256_HEX.test(intent.segmentHash) &&
    validSeq(intent.fromRevision, 1) &&
    (intent.confirmedRevision === null || (validSeq(intent.confirmedRevision, 1) && intent.fromRevision < intent.confirmedRevision));
}

/** An unconfirmed label already belongs to one owed segment; count that work once. Damage still holds. */
function heldRestoreIntents(intents: readonly RestoreIntent[], pending: readonly QueuedRow[]): number {
  return intents.filter((intent) => intent?.confirmedRevision !== null || !pending.some((row) =>
    row.documentId === intent.documentId && row.tx?.kind === "EVIDENCE_SEGMENT" && row.tx.segmentHash === intent.segmentHash,
  )).length;
}

/** A segment row as verified before the write; the write adds the base. */
type VerifiedSegment = {
  tx: Omit<EvidenceSegmentTransaction, "baseRevision">;
  predecessor: string | null;
  document: VersionedDocument;
  timing: EvidenceTiming;
};

/**
 * Verifies a recorder segment against its own bytes, BEFORE any transaction:
 * awaiting Web Crypto inside a Dexie transaction would end it (I6). The bytes
 * are copied first, so what is checked is what is stored and sent.
 */
async function verifySegment(
  documentId: string, input: EvidenceSegmentInput, savedAt: string, work?: VerifiedWorkOpening,
): Promise<VerifiedSegment> {
  if (!(input?.bytes instanceof Uint8Array) || !(input.document instanceof Uint8Array)) {
    throw new JournalError("invalid_input");
  }
  const segmentBytes = new Uint8Array(input.bytes);
  const documentBytes = new Uint8Array(input.document);
  const [payload, snapshot] = await Promise.all([
    verifyCanonicalEvidencePayloadV2(segmentBytes, work?.transactionFormat),
    snapshotVerifierFor(work)(documentBytes),
  ]);
  if (!payload.ok || !snapshot.ok || payload.sha256 !== input.sha256 ||
      payload.segment.documentId !== documentId ||
      payload.segment.finalDocumentHash !== snapshot.sha256) {
    throw new JournalError("invalid_input");
  }
  assertWorkSchema(documentId, snapshot.document, work);
  const { sequenceFrom, sequenceTo, events, predecessorSegmentHash } = payload.segment;
  const timing = input.timing;
  if (timing?.segmentHash !== payload.sha256 || timing.sequenceFrom !== sequenceFrom ||
      !Array.isArray(timing.events) || timing.events.length !== events.length) {
    throw new JournalError("invalid_input");
  }
  const timed = timing.events.map((event, index) => {
    const offsets = event?.stepOffsetsMs;
    if (event?.sequence !== sequenceFrom + index || !Array.isArray(offsets) ||
        offsets.length !== events[index]!.steps.length ||
        !offsets.every((ms) => Number.isSafeInteger(ms))) {
      throw new JournalError("invalid_input");
    }
    return { sequence: event.sequence, stepOffsetsMs: [...offsets] };
  });
  return {
    tx: {
      kind: "EVIDENCE_SEGMENT",
      // Derived from the bytes: a replay of this segment is the same key.
      clientTransactionId: `seg-${payload.sha256}`,
      segment: segmentBytes, segmentHash: payload.sha256, document: documentBytes,
      sequenceFrom, sequenceTo, createdAt: savedAt,
    },
    predecessor: predecessorSegmentHash,
    document: snapshot.document,
    timing: { segmentHash: payload.sha256, documentId, sequenceFrom, events: timed },
  };
}

/**
 * The open route's answer for `documentId`, its snapshot verified as exact JCS
 * of a valid document with `documentHash`, before any transaction.
 */
/** The checked fields of an open answer, the only source the journal writes from. */
type VerifiedOpening = {
  /** The exact bytes verified, kept for `readVerifiedWork`. */
  bytes: Uint8Array;
  documentHash: string;
  currentRevision: number;
  lastSequenceTo: number;
  headSegmentHash: string | null;
  evidenceProfileId: string;
  document: VersionedDocument;
};

function assertWorkSchema(documentId: string, document: VersionedDocument | undefined, work?: VerifiedWorkOpening): void {
  // A slides work holds only slides documents and a slides document sits only
  // under a slides opening: the text reader never takes one (no `work` given).
  if (work?.documentKind === "spreadsheet" || isSheetDocument(document)) {
    if (document && !(work?.documentKind === "spreadsheet" && isSheetDocument(document) && matchesWorkSchema(work, documentId, 1))) {
      throw new JournalError("invalid_input");
    }
    return;
  }
  if (work?.documentKind === "slides" || isSlidesDocument(document)) {
    if (document && !(work?.documentKind === "slides" && isSlidesDocument(document) && matchesWorkSchema(work, documentId, 1))) {
      throw new JournalError("invalid_input");
    }
    return;
  }
  if (document && (work ? !matchesWorkSchema(work, documentId, document.schemaVersion) : document.schemaVersion !== 1)) {
    throw new JournalError("invalid_input");
  }
}

async function verifyOpening(documentId: string, opened: EvidenceOpening, work?: VerifiedWorkOpening): Promise<VerifiedOpening> {
  if (opened === null || typeof opened !== "object") throw new JournalError("invalid_input");
  // Every field is read once, here: what is checked is what the writes use (#733).
  const {
    documentId: openedId, currentRevision, lastSequenceTo, headSegmentHash, evidenceProfileId, documentHash, document,
  } = opened;
  if (openedId !== documentId || !validSeq(currentRevision) || !validSeq(lastSequenceTo) ||
      !(headSegmentHash === null || (typeof headSegmentHash === "string" && SHA256_HEX.test(headSegmentHash))) ||
      // Only a profile a segment can carry (not blank, well-formed, at most
      // 120 UTF-16 units), so a work opened now can still build segments
      // offline later. `evidence.package` counts characters, so it is never
      // looser than this.
      !isEvidenceProfileIdV2(evidenceProfileId) ||
      !(document instanceof Uint8Array)) {
    throw new JournalError("invalid_input");
  }
  const bytes = new Uint8Array(document);
  const verified = await snapshotVerifierFor(work)(bytes);
  if (!verified.ok || verified.sha256 !== documentHash) throw new JournalError("invalid_input");
  assertWorkSchema(documentId, verified.document, work);
  if (work && (work.revision !== currentRevision || work.snapshotSha256 !== documentHash)) {
    throw new JournalError("invalid_input");
  }
  return { bytes, documentHash, currentRevision, lastSequenceTo, headSegmentHash, evidenceProfileId, document: verified.document };
}

/** The revision zero hash of each schema: the proof `verifyWorkOpening` accepted for `work`. */
const REVISION_ZERO_OF = {
  1: REVISION_ZERO_SHA256, 2: REVISION_ZERO_V2_SHA256, 3: REVISION_ZERO_V3_SHA256, 4: REVISION_ZERO_V4_SHA256, 5: REVISION_ZERO_V5_SHA256,
} as const;

/** The row `readVerifiedWork` verifies again: the answer `opening` checked under `work`. */
function storedOpening(documentId: string, opening: VerifiedOpening, work: VerifiedWorkOpening, verifiedAt: string): StoredOpening {
  if (work.documentKind === "spreadsheet") {
    return {
      documentId, currentRevision: opening.currentRevision, documentHash: opening.documentHash,
      headSegmentHash: opening.headSegmentHash, lastSequenceTo: opening.lastSequenceTo, document: opening.bytes,
      evidenceProfileId: opening.evidenceProfileId, schemaVersion: 1, documentKind: "spreadsheet",
      revisionZeroHash: SHEET_REVISION_ZERO_SHA256, verifiedAt,
    };
  }
  if (work.documentKind === "slides") {
    return {
      documentId, currentRevision: opening.currentRevision, documentHash: opening.documentHash,
      headSegmentHash: opening.headSegmentHash, lastSequenceTo: opening.lastSequenceTo, document: opening.bytes,
      evidenceProfileId: opening.evidenceProfileId, schemaVersion: 1, documentKind: "slides",
      revisionZeroHash: SLIDES_REVISION_ZERO_SHA256, verifiedAt,
    };
  }
  return {
    documentId, currentRevision: opening.currentRevision, documentHash: opening.documentHash,
    headSegmentHash: opening.headSegmentHash, lastSequenceTo: opening.lastSequenceTo, document: opening.bytes,
    evidenceProfileId: opening.evidenceProfileId, schemaVersion: work.schemaVersion,
    revisionZeroHash: REVISION_ZERO_OF[work.schemaVersion], verifiedAt,
  };
}

/** A stored opening of the right shape for `documentId`; anything else reads as none. */
function wellFormedOpening(documentId: string, row: StoredOpening | undefined): row is StoredOpening {
  const slides = row?.documentKind === "slides";
  const sheet = row?.documentKind === "spreadsheet";
  return row !== undefined && row !== null && typeof row === "object" && row.documentId === documentId &&
    validSeq(row.currentRevision) && validSeq(row.lastSequenceTo) &&
    typeof row.documentHash === "string" && SHA256_HEX.test(row.documentHash) &&
    (row.headSegmentHash === null || (typeof row.headSegmentHash === "string" && SHA256_HEX.test(row.headSegmentHash))) &&
    row.document instanceof Uint8Array && isEvidenceProfileIdV2(row.evidenceProfileId) &&
    (row.documentKind === undefined || row.documentKind === "slides" || row.documentKind === "spreadsheet") &&
    (sheet
      ? row.schemaVersion === 1 && row.revisionZeroHash === SHEET_REVISION_ZERO_SHA256
      : slides
      ? row.schemaVersion === 1 && row.revisionZeroHash === SLIDES_REVISION_ZERO_SHA256
      : (row.schemaVersion === 1 || row.schemaVersion === 2 || row.schemaVersion === 3 || row.schemaVersion === 4 || row.schemaVersion === 5) &&
        row.revisionZeroHash === REVISION_ZERO_OF[row.schemaVersion]);
}

/** Nothing on this document is owed to, or missing from, the server. */
function settledForLogout(meta: SyncMeta): boolean {
  if (meta.evidenceStopped !== undefined) return false;
  // A document opened from the server and never saved over holds only the
  // server's own text (`startEvidence`), so nothing local would be lost.
  return meta.state === "SYNCED" || (meta.localSeq === 0 && meta.evidenceHead !== undefined);
}

/** Work a sign-out must not delete; shared by `fenceAndDelete` and `peekLogoutHold` (D-118). */
function holdsUnsynced(
  pending: number, copies: number, snapshots: readonly { documentId: string }[], metas: readonly SyncMeta[],
): boolean {
  const settled = new Set(metas.filter(settledForLogout).map((meta) => meta.documentId));
  const snapshotIds = new Set(snapshots.map((snapshot) => snapshot.documentId));
  // A kept copy is the author's text, gone only when the author lets it go.
  return pending !== 0 || copies !== 0 ||
    snapshots.some((snapshot) => !settled.has(snapshot.documentId)) ||
    metas.some((meta) => !settled.has(meta.documentId) || !snapshotIds.has(meta.documentId));
}

type StoredCopy = Omit<SalvageCopy<VersionedDocument>, "id"> & { id?: number };

/**
 * The text the author kept that is not in the work yet: the take's own sequence is still the last one, so nothing was
 * written after it. Every later write moves the sequence, which settles the choice without a second record. An owed row
 * is such a write, and a record that starts its sequence again leaves no choice behind (`discardAfterSubmission`).
 * Its copies stay, so one without a choice may hold the same number as a newer take and is passed over.
 */
function owedKeep(copies: readonly StoredCopy[], meta: SyncMeta | undefined, pending: number): KeptText<VersionedDocument> | null {
  if (meta === undefined || pending !== 0 || sticky(meta.state)) return null;
  return copies.find((copy) => copy.keep !== undefined && copy.localSeq + 1 === meta.localSeq)?.keep ?? null;
}

/**
 * OPORAVAK-SLANJA: the newest copy when the text the author kept over it is not on the server, with the author's last
 * text; null otherwise. While the take is the last write that text is the kept one; after a later write it is the
 * document of this device, until the server confirms a revision past the one the author decided about. An older
 * copy's choice was settled by the newer take.
 */
function unreceivedKeep(
  copies: readonly StoredCopy[], meta: SyncMeta | undefined, snapshot: { revision: number; document: VersionedDocument } | undefined,
): { id: number; document: VersionedDocument } | null {
  const last = copies.reduce<StoredCopy | null>((newest, copy) => (newest === null || copy.id! > newest.id! ? copy : newest), null);
  if (last?.keep === undefined || meta === undefined) return null;
  if (last.localSeq + 1 === meta.localSeq) return { id: last.id!, document: last.keep.document };
  return snapshot !== undefined && snapshot.revision <= last.keep.revision ? { id: last.id!, document: snapshot.document } : null;
}

/** Whether a copy is the author's only sight of its text: replaced by the server's version, or kept and never received. */
export function outsideWork(copy: Pick<StoredCopy, "keep" | "kept" | "unreceived">): boolean {
  return copy.unreceived !== undefined || (copy.keep === undefined && copy.kept === undefined);
}

/** What one read of a document's rows tells; `undelivered`: the text the server does not take, null when there is none. */
export type DocumentPeek = { readonly held: boolean; readonly undelivered: VersionedDocument | null };
const NO_TEXT_HELD: DocumentPeek = { held: false, undelivered: null };

/**
 * One document's share of `holdsUnsynced` (DAN-699): rows owed, a record not
 * settled, or a snapshot and record that do not match. A kept copy is left
 * out: the author chose the server's text over it, unless it still waits to go
 * back into the work (`owedKeep`).
 */
function documentHolds(pending: number, snapshot: boolean, meta: SyncMeta | undefined, copies: readonly StoredCopy[]): boolean {
  if (pending !== 0 || owedKeep(copies, meta, pending)) return true;
  if (meta === undefined) return snapshot;
  return !snapshot || !settledForLogout(meta);
}

/**
 * A plain IndexedDB open whose creation is aborted: it never creates or
 * deletes the database and never changes its version. Null when none exists.
 */
async function openForPeek(scopeHash: string, options?: DexieOptions): Promise<IDBDatabase | null> {
  if (!/^[a-f0-9]{64}$/.test(scopeHash)) throw new JournalError("invalid_input");
  const factory = (options?.indexedDB ?? Dexie.dependencies.indexedDB) as Pick<IDBFactory, "open"> | undefined;
  if (!factory) throw new JournalError("incomplete_store");
  return new Promise<IDBDatabase | null>((resolve, reject) => {
    const request = factory.open(`ductus-journal-v1-${scopeHash}`);
    let missing = false;
    request.onupgradeneeded = () => {
      missing = true;
      request.transaction?.abort();
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = (event) => {
      event.preventDefault();
      if (missing) resolve(null);
      else reject(request.error ?? new JournalError("incomplete_store"));
    };
    request.onblocked = () => reject(new JournalError("logout_blocked"));
  });
}

export type LogoutHold = { pending: number; copies: number; kept: boolean };

const NOTHING_HELD: LogoutHold = { pending: 0, copies: 0, kept: false };

export type JournalOptions = {
  /** How long a blocked deletion may stay blocked before `logout_blocked`. */
  logoutBlockedTimeoutMs?: number;
};

export class AtomicDexieJournal {
  private readonly db: JournalDatabase;
  private readonly blockedTimeoutMs: number;
  /** This instance's own logout: fence written, then database deleted. */
  private logout: "none" | "fenced" | "destroyed" = "none";
  /** The one fence-and-delete run in flight, shared by concurrent callers. */
  private deletion: Promise<void> | null = null;
  private deletionBlocked = false;
  private readonly blockedListeners = new Set<() => void>();

  /**
   * What this journal holds back from a sign-out. A plain IndexedDB open
   * whose creation is aborted: it never creates or deletes the database and
   * never changes its version; no lock, no write, no fence. A fenced journal
   * holds nothing by the fence's own rule; unexpected stores hold nothing.
   */
  static async peekLogoutHold(scopeHash: string, options?: DexieOptions): Promise<LogoutHold> {
    const db = await openForPeek(scopeHash, options);
    if (!db) return NOTHING_HELD;
    try {
      const names = new Set(Array.from(db.objectStoreNames));
      if (!["snapshots", "pending", "meta"].every((name) => names.has(name))) return NOTHING_HELD;
      const tx = db.transaction([...names], "readonly");
      const ask = <T,>(name: string, read: (store: IDBObjectStore) => IDBRequest<T>, none: T): Promise<T> =>
        !names.has(name) ? Promise.resolve(none) : new Promise<T>((resolve, reject) => {
          const request = read(tx.objectStore(name));
          request.onsuccess = () => resolve(reveal(scopeHash, name, request.result));
          request.onerror = () => reject(request.error);
        });
      const all = <T,>(name: string) => ask<T[]>(name, (store) => store.getAll() as IDBRequest<T[]>, []);
      const count = (name: string) => ask(name, (store) => store.count(), 0);
      const [fence, rows, copies, snapshots, metas, intents, works, changes, shipments] = await Promise.all([
        all<JournalControl>("control"), all<QueuedRow>("pending"), count("salvage"),
        all<{ documentId: string }>("snapshots"), all<SyncMeta>("meta"), all<RestoreIntent>("restoreIntents"),
        all<unknown>("unsentWorks"), all<unknown>("unsentChanges"), count("unsentShipments"),
      ]);
      if (fence.some((row) => row.key === "logout")) return NOTHING_HELD;
      const unsent = unsentWorksHeld(works, changes, shipments);
      // The caller reads a failure as "unknown", never as nothing held.
      if (unsent === null) throw new JournalError("incomplete_store");
      const pending = rows.length + heldRestoreIntents(intents, rows) + unsent;
      return { pending, copies, kept: holdsUnsynced(pending, copies, snapshots, metas) };
    } finally {
      db.close();
    }
  }

  /**
   * Whether this device holds text of one document the server does not have
   * (DAN-699): the same read as `peekLogoutHold`, by document. Submission is
   * not sent while it is true. A fenced journal holds nothing.
   */
  static async peekDocumentHold(scopeHash: string, documentId: string, options?: DexieOptions): Promise<boolean> {
    return (await AtomicDexieJournal.peekDocumentText(scopeHash, documentId, options)).held;
  }

  /**
   * OPORAVAK-SLANJA: `peekDocumentHold`, and the text of this device when the server takes no more of it until the
   * author chooses (`adoptDivergence` with "refused"): the oldest owed row was refused for good, or the recorder
   * stopped and nothing is owed.
   */
  static async peekDocumentText(scopeHash: string, documentId: string, options?: DexieOptions): Promise<DocumentPeek> {
    if (!validDocumentId(documentId)) throw new JournalError("invalid_input");
    const db = await openForPeek(scopeHash, options);
    if (!db) return NO_TEXT_HELD;
    try {
      const names = new Set(Array.from(db.objectStoreNames));
      if (!["snapshots", "pending", "meta"].every((name) => names.has(name))) return NO_TEXT_HELD;
      const tx = db.transaction([...names], "readonly");
      const ask = <T,>(name: string, read: (store: IDBObjectStore) => IDBRequest<T>, none: T): Promise<T> =>
        !names.has(name) ? Promise.resolve(none) : new Promise<T>((resolve, reject) => {
          const request = read(tx.objectStore(name));
          request.onsuccess = () => resolve(reveal(scopeHash, name, request.result));
          request.onerror = () => reject(request.error);
        });
      const [fence, rows, snapshot, meta, intents, changes, shipments, copies] = await Promise.all([
        ask<JournalControl[]>("control", (store) => store.getAll() as IDBRequest<JournalControl[]>, []),
        ask<{ localSeq: number }[]>("pending", (store) => store.index("documentId").getAll(documentId) as IDBRequest<{ localSeq: number }[]>, []),
        ask<{ document: VersionedDocument } | undefined>("snapshots", (store) => store.get(documentId) as IDBRequest<{ document: VersionedDocument } | undefined>, undefined),
        ask<SyncMeta | undefined>("meta", (store) => store.get(documentId) as IDBRequest<SyncMeta | undefined>, undefined),
        ask("restoreIntents", (store) => store.index("documentId").count(documentId), 0),
        ask("unsentChanges", (store) => store.index("documentId").count(documentId), 0),
        ask("unsentShipments", (store) => store.count(documentId), 0),
        ask<StoredCopy[]>("salvage", (store) => store.index("documentId").getAll(documentId) as IDBRequest<StoredCopy[]>, []),
      ]);
      if (fence.some((row) => row.key === "logout")) return NO_TEXT_HELD;
      const undelivered = rows.length === 0 ? meta?.evidenceStopped !== undefined
        : meta?.refusedLocalSeq !== undefined && meta.refusedLocalSeq === Math.min(...rows.map((row) => row.localSeq));
      return { held: documentHolds(rows.length + intents + changes + shipments, snapshot !== undefined, meta, copies), undelivered: undelivered && snapshot ? snapshot.document : null };
    } finally {
      db.close();
    }
  }

  /**
   * OPORAVAK-SLANJA: whether this device keeps a copy of `documentId` that "Povijest rada" would list (`outsideWork`),
   * for a tab that cannot read the copies themselves. The same peek as above; a fenced journal holds nothing.
   */
  static async peekCopies(scopeHash: string, documentId: string, options?: DexieOptions): Promise<boolean> {
    if (!validDocumentId(documentId)) throw new JournalError("invalid_input");
    const db = await openForPeek(scopeHash, options);
    if (!db) return false;
    try {
      const names = new Set(Array.from(db.objectStoreNames));
      if (!names.has("salvage")) return false;
      const tx = db.transaction([...names], "readonly");
      const ask = <T,>(request: IDBRequest<T>): Promise<T> => new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const [fence, copies] = await Promise.all([
        names.has("control") ? ask(tx.objectStore("control").getAll() as IDBRequest<JournalControl[]>) : [],
        ask(tx.objectStore("salvage").index("documentId").getAll(documentId) as IDBRequest<StoredCopy[]>),
      ]);
      return !fence.some((row) => row.key === "logout") && (await reveal(scopeHash, "salvage", copies)).some(outsideWork);
    } finally {
      db.close();
    }
  }

  /**
   * NF-S-OFFLINE-WEB-2: the documents this person's journal holds on this device (a local copy or
   * changes still to send), sorted, so a desk without a network can offer only works this device
   * already has. The same peek as above: never creates the database, writes nothing, takes no lock.
   * Only the given scope's database is read, so another person's journal on the same browser is
   * never listed; a fenced (signed-out) journal, a missing one or unexpected stores list nothing.
   */
  static async peekDocumentIds(scopeHash: string, options?: DexieOptions): Promise<readonly string[]> {
    const db = await openForPeek(scopeHash, options);
    if (!db) return [];
    try {
      const names = new Set(Array.from(db.objectStoreNames));
      if (!["snapshots", "pending", "meta"].every((name) => names.has(name))) return [];
      const tx = db.transaction([...names], "readonly");
      const keys = <T,>(name: string, read: (store: IDBObjectStore) => IDBRequest<T[]>): Promise<T[]> =>
        !names.has(name) ? Promise.resolve([]) : new Promise<T[]>((resolve, reject) => {
          const request = read(tx.objectStore(name));
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      const [fence, snapshots, pending, changes] = await Promise.all([
        keys<JournalControl>("control", (store) => store.getAll()),
        keys<IDBValidKey>("snapshots", (store) => store.getAllKeys()),
        keys<{ documentId?: unknown }>("pending", (store) => store.getAll()),
        keys<IDBValidKey>("unsentChanges", (store) => store.getAllKeys()),
      ]);
      if (fence.some((row) => row.key === "logout")) return [];
      const ids = new Set<string>();
      for (const key of snapshots) if (typeof key === "string" && validDocumentId(key)) ids.add(key);
      for (const row of pending) {
        if (typeof row?.documentId === "string" && validDocumentId(row.documentId)) ids.add(row.documentId);
      }
      for (const key of changes) if (Array.isArray(key) && validDocumentId(key[0])) ids.add(key[0]);
      return [...ids].sort();
    } finally {
      db.close();
    }
  }

  /** Requires an opaque 64-character lower-case SHA-256 hex principal scope. */
  constructor(scopeHash: string, options?: DexieOptions, journalOptions?: JournalOptions) {
    if (!/^[a-f0-9]{64}$/.test(scopeHash)) throw new JournalError("invalid_input");
    this.db = new JournalDatabase(`ductus-journal-v1-${scopeHash}`, options);
    const timeout = journalOptions?.logoutBlockedTimeoutMs;
    this.blockedTimeoutMs =
      typeof timeout === "number" && Number.isFinite(timeout) && timeout >= 0 ? timeout : 3_000;
    this.db.on("blocked", () => {
      if (this.deletion) {
        this.deletionBlocked = true;
        for (const notify of this.blockedListeners) notify();
      }
    });
  }

  private loggedOut(): boolean {
    return this.logout !== "none" || this.db.deletedElsewhere;
  }

  /**
   * Runs a store operation. Once logout has started here or the database was
   * deleted under this instance, the instance is spent and fails closed. An
   * instance that has opened the database never re-creates it; one that has
   * not opened it yet cannot tell and creates it (see the contract above).
   */
  private async whileUsable<T>(operation: () => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      if (this.loggedOut()) throw new JournalError("logout_in_progress");
      try {
        return await operation();
      } catch (error) {
        // A persisted pagehide can close Dexie between scheduling and
        // creating the IDB transaction. Only retry this pre-start failure
        // once, with auto-open still enabled and no underlying open error.
        if (attempt === 0 && error instanceof Error && error.name === Dexie.errnames.OpenFailed &&
            !("inner" in error && error.inner != null) && !this.db.isOpen() && !this.db.hasFailed()) continue;
        throw this.failure(error, this.loggedOut());
      }
    }
  }

  /**
   * A deletion can close the connection under a running call, and a refused
   * re-creation surfaces as Dexie's open failure: both mean `spent`.
   */
  private failure(error: unknown, spent: boolean): unknown {
    if (this.db.deletedElsewhere) this.db.close(); // no further auto-open
    return spent && !(error instanceof JournalError)
      ? new JournalError("logout_in_progress") : error;
  }

  /**
   * True when a logout fenced this principal's journal but its deletion has
   * not completed (crash, closed browser, blocked or failed deletion). Saving
   * is refused in that state; see the sign-in contract above. Opens the
   * journal, so call it only for the currently authenticated principal.
   */
  async hasPendingLogout(): Promise<boolean> {
    if (this.logout === "fenced") return true;
    return this.whileUsable(async () => (await this.db.control.get("logout")) !== undefined);
  }

  /**
   * The rows are typed as replacements, which every document without evidence
   * holds. A document with evidence holds segments only: read it with
   * `readEvidence`, or as `DrainJournal` does, over rows of either kind.
   */
  /** `write` is this journal's last, should the sign-in end while its sheet is open (`session-key.ts`). */
  beforeLocks(write: () => Promise<unknown>): () => void {
    return beforeJournalLocks(this.db.name.slice("ductus-journal-v1-".length), this.db, write);
  }

  async read(documentId: string): Promise<JournalContents> {
    const contents = await this.readAny(documentId);
    // A snapshot of a schema this reader does not know is refused. One whose
    // version is not a number at all (a BigInt, a Map in its place) is damage,
    // not another version: it is returned as stored so the saver's own
    // validation names it corrupt, never older or empty text (#206 17).
    const document = contents.snapshot?.document;
    if (typeof document?.schemaVersion === "number") assertWorkSchema(documentId, document);
    return contents as JournalContents;
  }

  /** `read` for a document with evidence; rows of another kind are `mixed_queue`. */
  async readEvidence(documentId: string): Promise<JournalContents<EvidenceSegmentTransaction>>;
  async readEvidence(documentId: string, work: VerifiedWorkOpening): Promise<JournalContents<EvidenceSegmentTransaction, VersionedDocument>>;
  async readEvidence(documentId: string, work?: VerifiedWorkOpening): Promise<JournalContents<EvidenceSegmentTransaction, VersionedDocument>> {
    const contents = await this.readAny(documentId);
    if (contents.pending.some((row) => !isSegmentRow(row))) throw new JournalError("mixed_queue");
    assertWorkSchema(documentId, contents.snapshot?.document, work);
    return contents as JournalContents<EvidenceSegmentTransaction, VersionedDocument>;
  }

  /**
   * Restore annotations still owed by this owner. An unconfirmed intent must still name a queued
   * segment; a confirmed one must fit the receipt-advanced snapshot and local timing record. Reads
   * are fenced like writes, so a previous session never resumes this owner's requests after logout.
   */
  async readRestoreIntents(documentId: string, work?: VerifiedWorkOpening): Promise<RestoreIntent[]> {
    if (!validDocumentId(documentId)) throw new JournalError("invalid_input");
    return this.whileUsable(() => this.db.transaction(
      "r", [this.db.snapshots, this.db.pending, this.db.meta, this.db.control, this.db.timings, this.db.restoreIntents],
      async () => {
        const [fence, snapshot, prior, rows, intents] = await Promise.all([
          this.db.control.get("logout"), this.db.snapshots.get(documentId), this.db.meta.get(documentId),
          this.db.pending.where("documentId").equals(documentId).toArray(),
          this.db.restoreIntents.where("documentId").equals(documentId).toArray(),
        ]);
        if (fence) throw new JournalError("logout_in_progress");
        assertConsistent(documentId, prior, snapshot, rows);
        assertWorkSchema(documentId, snapshot?.document, work);
        if (intents.length === 0) return [];
        if (!snapshot || !validSeq(snapshot.revision) || !prior?.evidenceHead ||
            !validSeq(prior.evidenceHead.lastSequenceTo) || rows.some((row) => !isSegmentRow(row))) {
          throw new JournalError("incomplete_store");
        }
        const head = prior.evidenceHead;
        if (head.segmentHash === null ? head.lastSequenceTo !== 0 :
            typeof head.segmentHash !== "string" || !SHA256_HEX.test(head.segmentHash) || head.lastSequenceTo < 1) {
          throw new JournalError("incomplete_store");
        }
        const document = snapshot.document;
        const schemaVersion = (document as { schemaVersion?: unknown })?.schemaVersion;
        const checked = schemaVersion === 5 ? validateDocumentV5(document)
          : schemaVersion === 4 ? validateDocumentV4(document) : validateVersionedDocument(document);
        if (!checked.ok) throw new JournalError("incomplete_store");
        for (const intent of intents) {
          if (!wellFormedRestore(documentId, intent)) throw new JournalError("incomplete_store");
        }
        // Ordinary writes retry annotations too; their unrelated timing history is not needed here.
        const timings = await this.db.timings.bulkGet(intents.map((intent) => intent.segmentHash));
        for (const [index, intent] of intents.entries()) {
          const matching = rows.filter((row) => row.tx.kind === "EVIDENCE_SEGMENT" && row.tx.segmentHash === intent.segmentHash);
          const timing = timings[index];
          if (!timing || timing.documentId !== documentId || timing.segmentHash !== intent.segmentHash ||
              !validSeq(timing.sequenceFrom, 1) || !Array.isArray(timing.events) || timing.events.length === 0 ||
              timing.events.some((event, index) => event?.sequence !== timing.sequenceFrom + index ||
                !Array.isArray(event.stepOffsetsMs) || !event.stepOffsetsMs.every((ms) => Number.isSafeInteger(ms)))) {
            throw new JournalError("incomplete_store");
          }
          const sequenceTo = timing.sequenceFrom + timing.events.length - 1;
          if (!validSeq(sequenceTo, 1)) throw new JournalError("incomplete_store");
          if (intent.confirmedRevision === null) {
            const transaction = matching[0]?.tx;
            if (matching.length !== 1 || transaction?.kind !== "EVIDENCE_SEGMENT" ||
                !validSeq(transaction.baseRevision) || transaction.baseRevision === Number.MAX_SAFE_INTEGER ||
                intent.fromRevision > transaction.baseRevision ||
                transaction.sequenceFrom !== timing.sequenceFrom || transaction.sequenceTo !== sequenceTo) {
              throw new JournalError("incomplete_store");
            }
          } else if (matching.length !== 0 || intent.confirmedRevision > snapshot.revision ||
              sequenceTo > prior.evidenceHead.lastSequenceTo) {
            throw new JournalError("incomplete_store");
          }
        }
        return intents.sort((a, b) => (a.confirmedRevision ?? Number.MAX_SAFE_INTEGER) -
          (b.confirmedRevision ?? Number.MAX_SAFE_INTEGER) || a.segmentHash.localeCompare(b.segmentHash));
      },
    ));
  }

  /** Only the exact acknowledged revision's matching annotation may release this intent. Repeats are harmless. */
  async completeRestoreIntent(documentId: string, segmentHash: string, revision: number): Promise<void> {
    if (!validDocumentId(documentId) || typeof segmentHash !== "string" || !SHA256_HEX.test(segmentHash) || !validSeq(revision, 1)) {
      throw new JournalError("invalid_input");
    }
    return this.whileUsable(() => this.db.transaction(
      "rw", [this.db.restoreIntents, this.db.control], async () => {
        if (await this.db.control.get("logout")) throw new JournalError("logout_in_progress");
        const intent = await this.db.restoreIntents.get([documentId, segmentHash]);
        if (intent === undefined) return;
        if (!wellFormedRestore(documentId, intent)) throw new JournalError("incomplete_store");
        if (intent.confirmedRevision !== revision) throw new JournalError("unconfirmed_sync");
        await this.db.restoreIntents.delete([documentId, segmentHash]);
      },
    ));
  }

  private async readAny(documentId: string): Promise<JournalContents<QueuedTransaction, VersionedDocument>> {
    if (!validDocumentId(documentId)) throw new JournalError("invalid_input");
    return this.whileUsable(() =>
      this.db.transaction("r", this.db.snapshots, this.db.pending, this.db.meta, async () => {
        const [snapshot, pending, meta] = await Promise.all([
          this.db.snapshots.get(documentId),
          this.db.pending.where("documentId").equals(documentId).sortBy("localSeq"),
          this.db.meta.get(documentId),
        ]);
        return { snapshot: snapshot ?? null, pending, meta: meta ?? null };
      }));
  }

  /** No network, ACK, pending-row deletion, or silent conflict resolution. */
  async saveLocal(
    documentId: string, input: DocumentTransaction, savedAt: string, expectedLocalSeq: number,
  ): Promise<LocalSaveResult> {
    if (!validDocumentId(documentId) || !canonicalUtc(savedAt) || !validSeq(expectedLocalSeq)) {
      throw new JournalError("invalid_input");
    }
    const tx = canonicalTx(documentId, input);
    // IndexedDB serializes overlapping readwrite transactions over these
    // stores, including transactions from multiple tabs/instances.
    return this.whileUsable(() => this.db.transaction(
      "rw", this.db.snapshots, this.db.pending, this.db.meta, this.db.control,
      async () => {
        const { prior, snapshotBefore, localSeq } =
          await this.readForWrite(documentId, expectedLocalSeq, tx.clientTransactionId, false);
        // The base never moves back: the editor keeps the base it loaded,
        // while `recordAnswer` may have moved it onto this client's own ACK,
        // which the new candidate was written on top of.
        const snapshot: JournalSnapshot = {
          documentId, revision: Math.max(snapshotBefore?.revision ?? 0, tx.baseRevision),
          document: tx.document, savedAt,
        };
        const pending: PendingTransaction = {
          documentId, localSeq, tx, queuedAt: savedAt,
        };
        // A send in flight stays owed: the marker survives the save, or a
        // reload would send the new row on a base that may already be gone.
        const meta: SyncMeta = {
          documentId, localSeq, state: "LOCAL_DURABLE",
          ...(prior?.awaitingReceipt ? { awaitingReceipt: prior.awaitingReceipt } : {}),
        };

        // A failure in any later put MUST roll back every earlier put.
        await this.db.snapshots.put(snapshot);
        await this.db.pending.put(pending);
        await this.db.meta.put(meta);
        return { localSeq, snapshot, pending, meta };
      },
    ));
  }

  /**
   * The checks every local write shares, in one order: logout fence, a
   * consistent store, no sticky state, the cross-tab sequence CAS, no reused
   * key, a sequence left. A document has one kind of row (F-8 3d-2a): a
   * document with evidence takes segments only, any other one `saveLocal`.
   */
  private async readForWrite(
    documentId: string, expectedLocalSeq: number, clientTransactionId: string | null, evidence: boolean,
  ): Promise<{
    prior: SyncMeta | undefined; snapshotBefore: JournalSnapshot<VersionedDocument> | undefined;
    rows: QueuedRow[]; localSeq: number;
  }> {
    const [logoutFence, prior, snapshotBefore, rows] = await Promise.all([
      this.db.control.get("logout"),
      this.db.meta.get(documentId),
      this.db.snapshots.get(documentId),
      this.db.pending.where("documentId").equals(documentId).sortBy("localSeq"),
    ]);
    // The logout precondition is serialized with every local write over
    // this same object store. A stale tab cannot save between the
    // pre-delete check and deletion of the previous principal's journal.
    if (logoutFence) throw new JournalError("logout_in_progress");
    assertConsistent(documentId, prior, snapshotBefore, rows);
    if (sticky(prior?.state)) throw new JournalError("sticky_state");
    const high = prior?.localSeq ?? 0;
    // Cross-tab optimistic CAS: a stale tab must not overwrite a newer
    // local snapshot even though IndexedDB serializes the actual writes.
    if (expectedLocalSeq !== high) {
      throw new JournalError("stale_local_sequence");
    }
    if (rows.some((row) => row.tx.clientTransactionId === clientTransactionId)) {
      throw new JournalError("duplicate_transaction");
    }
    if (high === Number.MAX_SAFE_INTEGER) {
      throw new JournalError("sequence_exhausted");
    }
    if ((prior?.evidenceHead !== undefined) !== evidence || rows.some((row) => isSegmentRow(row) !== evidence)) {
      throw new JournalError("mixed_queue");
    }
    return { prior, snapshotBefore, rows, localSeq: high + 1 };
  }

  /**
   * F-8 3d-2a: makes `documentId` a document with evidence, from the open
   * route's answer: the snapshot is the server's bytes (verified as exact JCS
   * of a valid document with `documentHash`), its revision the server's, and
   * the chain head the server's. Only while nothing is owed: with a queue the
   * local chain is the only way on (`queue_not_empty`), and after the recorder
   * stopped the device holds text the server lacks (`evidence_stopped`).
   */
  async startEvidence(documentId: string, opened: EvidenceOpening, openedAt: string, work?: VerifiedWorkOpening): Promise<SyncMeta> {
    if (!validDocumentId(documentId) || !canonicalUtc(openedAt)) throw new JournalError("invalid_input");
    const opening = await verifyOpening(documentId, opened, work);
    return this.whileUsable(() => this.db.transaction(
      "rw", [this.db.snapshots, this.db.pending, this.db.meta, this.db.control, this.db.works],
      async () => {
        const [logoutFence, prior, snapshotBefore, rows] = await Promise.all([
          this.db.control.get("logout"),
          this.db.meta.get(documentId),
          this.db.snapshots.get(documentId),
          this.db.pending.where("documentId").equals(documentId).toArray(),
        ]);
        if (logoutFence) throw new JournalError("logout_in_progress");
        assertConsistent(documentId, prior, snapshotBefore, rows);
        assertWorkSchema(documentId, snapshotBefore?.document, work);
        if (sticky(prior?.state)) throw new JournalError("sticky_state");
        if (prior?.evidenceStopped !== undefined) throw new JournalError("evidence_stopped");
        if (rows.length > 0) throw new JournalError("queue_not_empty");
        // An answer the server gave before this device's last receipt, read
        // late (a stale tab), never moves the revision or the head back.
        if (opening.currentRevision < (snapshotBefore?.revision ?? 0) ||
            opening.lastSequenceTo < (prior?.evidenceHead?.lastSequenceTo ?? 0)) {
          throw new JournalError("invalid_input");
        }
        const meta: SyncMeta = {
          ...(prior ?? { documentId, localSeq: 0, state: "LOCAL_DURABLE" }),
          evidenceHead: { segmentHash: opening.headSegmentHash, lastSequenceTo: opening.lastSequenceTo },
          evidenceProfileId: opening.evidenceProfileId,
        };
        await this.db.snapshots.put({
          documentId, revision: opening.currentRevision, document: opening.document, savedAt: openedAt,
        });
        await this.db.meta.put(meta);
        // Only under a verified opening; a v1 record stays exactly as before.
        if (work) await this.db.works.put(storedOpening(documentId, opening, work, openedAt));
        return meta;
      },
    ));
  }

  /**
   * F-8 3d-2a: queues one recorder segment and makes the document after it
   * the snapshot, in ONE transaction with the sequence, the state and the
   * timing record (I6): no snapshot without its segment, and no segment
   * without its snapshot. The segment must continue the chain (I1): the last
   * queued row, or the head when nothing is queued. Every hash is taken before
   * the transaction; inside it only comparisons remain. The key is derived
   * from the segment's hash and the base is the snapshot's revision; the drain
   * fast-forwards it onto this client's own receipts.
   */
  async saveSegment(
    documentId: string, input: EvidenceSegmentInput, savedAt: string, expectedLocalSeq: number,
  ): Promise<LocalSaveResult<EvidenceSegmentTransaction>>;
  async saveSegment(
    documentId: string, input: EvidenceSegmentInput, savedAt: string, expectedLocalSeq: number, work: VerifiedWorkOpening,
  ): Promise<LocalSaveResult<EvidenceSegmentTransaction, VersionedDocument>>;
  async saveSegment(
    documentId: string, input: EvidenceSegmentInput, savedAt: string, expectedLocalSeq: number, work?: VerifiedWorkOpening,
  ): Promise<LocalSaveResult<EvidenceSegmentTransaction, VersionedDocument>> {
    if (!validDocumentId(documentId) || !canonicalUtc(savedAt) || !validSeq(expectedLocalSeq)) {
      throw new JournalError("invalid_input");
    }
    // KR-V4-RESOLUTION: copied before any await, so what is checked is what is stored and sent.
    const claimed: unknown = input?.resolution;
    const resolution = claimed === undefined ? undefined : { ...(claimed as object) };
    const unreceived: unknown = input?.stepsNotReceived;
    if (unreceived !== undefined && unreceived !== true) throw new JournalError("invalid_input");
    const interruption: unknown = input?.interruption;
    if (interruption !== undefined && (interruption !== "offline" || unreceived !== true)) throw new JournalError("invalid_input");
    const offline = input?.offline === true;
    // Copy before verification awaits: the intent can never shift to a different source later.
    const restoreFromRevision = input?.restoreFromRevision;
    if (restoreFromRevision !== undefined && !validSeq(restoreFromRevision, 1)) throw new JournalError("invalid_input");
    const verified = await verifySegment(documentId, input, savedAt, work);
    return this.whileUsable(() => this.db.transaction(
      "rw", [this.db.snapshots, this.db.pending, this.db.meta, this.db.control, this.db.timings, this.db.restoreIntents],
      async () => {
        const { prior, snapshotBefore, rows, localSeq } =
          await this.readForWrite(documentId, expectedLocalSeq, verified.tx.clientTransactionId, true);
        assertWorkSchema(documentId, snapshotBefore?.document, work);
        if (prior!.evidenceStopped !== undefined) throw new JournalError("evidence_stopped");
        const last = rows.at(-1)?.tx as EvidenceSegmentTransaction | undefined;
        const head = last
          ? { segmentHash: last.segmentHash, lastSequenceTo: last.sequenceTo }
          : prior!.evidenceHead!;
        if (verified.tx.sequenceFrom !== head.lastSequenceTo + 1 || verified.predecessor !== head.segmentHash) {
          throw new JournalError("chain_broken");
        }
        const baseRevision = snapshotBefore!.revision;
        if (restoreFromRevision !== undefined && (!validSeq(baseRevision) ||
            baseRevision === Number.MAX_SAFE_INTEGER || restoreFromRevision > baseRevision)) throw new JournalError("invalid_input");
        // A resolution keeps the local text over a revision below this row's base, or the row is not queued.
        if (resolution !== undefined && !isEvidenceResolution(resolution, baseRevision)) throw new JournalError("invalid_input");
        const tx: EvidenceSegmentTransaction = {
          ...verified.tx, baseRevision, ...(resolution === undefined ? {} : { resolution }),
          ...(unreceived === undefined ? {} : { stepsNotReceived: true }),
          ...(interruption === undefined ? {} : { interruption }),
        };
        const snapshot: JournalSnapshot<VersionedDocument> = {
          documentId, revision: snapshotBefore!.revision, document: verified.document, savedAt,
        };
        const pending: PendingTransaction<EvidenceSegmentTransaction> = {
          documentId, localSeq, tx, queuedAt: savedAt, ...(offline ? { offline: true } : {}),
        };
        const meta: SyncMeta = { ...prior!, localSeq, state: "LOCAL_DURABLE" };
        delete meta.lastError;
        await this.db.pending.put(pending);
        await this.db.snapshots.put(snapshot);
        await this.db.timings.put(verified.timing);
        if (restoreFromRevision !== undefined) await this.db.restoreIntents.add({
          documentId, segmentHash: tx.segmentHash, fromRevision: restoreFromRevision, confirmedRevision: null,
        });
        await this.db.meta.put(meta);
        return { localSeq, snapshot, pending, meta };
      },
    ));
  }

  /**
   * F-8 3d-2a: the recorder stopped (`CaptureError`), so the author's text is
   * saved without evidence: the snapshot moves, no row is queued, and the
   * document is marked `evidenceStopped` for good (I2). Rows queued before the
   * stop still drain; the document is never SYNCED again and blocks logout.
   */
  async saveUncovered(
    documentId: string, document: VersionedDocument, reason: EvidenceStop,
    savedAt: string, expectedLocalSeq: number, work?: VerifiedWorkOpening,
  ): Promise<SyncMeta> {
    const checked = work?.documentKind === "spreadsheet"
      ? ((v) => (v.ok ? { ok: true as const, doc: v.value } : { ok: false as const }))(validateSheetDocument(document)) as unknown as ReturnType<typeof validateDocument>
      : work?.documentKind === "slides"
      ? validateSlidesDocument(document) as unknown as ReturnType<typeof validateDocument>
      // KR-V4-WEB: a v4 work takes only a v4 document; no other work takes one.
      : work?.schemaVersion === 4
      ? validateDocumentV4(document) as unknown as ReturnType<typeof validateDocument>
      : work?.schemaVersion === 5
      ? validateDocumentV5(document) as unknown as ReturnType<typeof validateDocument>
      : (work ? validateVersionedDocument : validateDocument)(document);
    if (!validDocumentId(documentId) || !canonicalUtc(savedAt) || !validSeq(expectedLocalSeq) ||
        !checked.ok || !["gap", "unsupported_step", "block_identity", "too_large"].includes(reason)) {
      throw new JournalError("invalid_input");
    }
    assertWorkSchema(documentId, checked.doc, work);
    return this.whileUsable(() => this.db.transaction(
      "rw", this.db.snapshots, this.db.pending, this.db.meta, this.db.control,
      async () => {
        const { prior, snapshotBefore, localSeq } =
          await this.readForWrite(documentId, expectedLocalSeq, null, true);
        assertWorkSchema(documentId, snapshotBefore?.document, work);
        const meta: SyncMeta = {
          ...prior!, localSeq, state: "LOCAL_DURABLE",
          evidenceStopped: prior!.evidenceStopped ?? reason,
        };
        delete meta.lastError;
        await this.db.snapshots.put({ ...snapshotBefore!, document: checked.doc, savedAt });
        await this.db.meta.put(meta);
        return meta;
      },
    ));
  }

  /**
   * Records that `sent` is about to leave, BEFORE the request does: the
   * marker (`awaitingReceiptFor`) and SYNCING in one transaction. A hold
   * already on `sent` is kept as it is; a hold on another row, or a diverged
   * one, refuses (`held_elsewhere`), since `planDrain` would never send it.
   */
  async beginSend(documentId: string, sent: QueuedRow): Promise<SyncMeta> {
    if (!validDocumentId(documentId) || !validSent(documentId, sent)) {
      throw new JournalError("invalid_input");
    }
    return this.whileUsable(() => this.db.transaction(
      "rw", this.db.snapshots, this.db.pending, this.db.meta, this.db.control,
      async () => {
        // Sending needs only the key. Keep the check in this same write transaction.
        const { prior, rows } = await this.readSendState(
          documentId, this.db.snapshots.where(":id").equals(documentId).count(),
        );
        if (sticky(prior.state)) throw new JournalError("sticky_state");
        if (!rows.some((row) => sameRow(row, sent))) throw new JournalError("not_queued");
        const held = prior.awaitingReceipt;
        if (held && (isDiverged(held) || !sameRow(held, sent))) {
          throw new JournalError("held_elsewhere");
        }
        const meta: SyncMeta = {
          ...prior, state: "SYNCING", awaitingReceipt: held ?? awaitingReceiptFor(sent),
        };
        await this.db.meta.put(meta);
        return meta;
      },
    ));
  }

  /**
   * Records the server's answer to `sent`. Call `outcomeToEvents` first: only
   * an outcome it verified has an `ackedRevision`, and one it found settled
   * changes nothing here (`nextAwaitingReceipt`).
   *
   * Rows up to `sent.localSeq` are deleted only when the answer is a verified
   * receipt for `sent`, `sent` is still queued and the hold is released; the
   * snapshot's base revision then moves forward, never back. `state` (null
   * keeps the stored one) may be SYNCED only when that deletion happened and
   * left the queue empty (`unconfirmed_sync`), in the same transaction.
   * A CONFLICT or RECOVERY_REQUIRED stays until a recovery decision.
   */
  async recordAnswer<T extends QueuedTransaction = DocumentTransaction>(
    documentId: string, sent: PendingTransaction<T>, outcome: DrainOutcome, state: SyncState | null,
  ): Promise<AnswerResult<T>> {
    if (!validDocumentId(documentId) || !validSent(documentId, sent) ||
        (state !== null && !ANSWER_STATES.has(state))) {
      throw new JournalError("invalid_input");
    }
    return this.whileUsable(() => this.db.transaction(
      "rw", [this.db.snapshots, this.db.pending, this.db.meta, this.db.control, this.db.restoreIntents],
      async () => {
        const { prior, snapshot, rows } = await this.readForAnswer(documentId);
        const stored = rows.find((row) => sameRow(row, sent));
        // With evidence a row leaves only with its receipt or with the take of
        // the server's version: an answer for it, from any tab, is late.
        if (prior.evidenceHead !== undefined && stored === undefined) {
          return { meta: prior, pending: rows as PendingTransaction<T>[], ackedRevision: null };
        }
        if (sticky(prior.state) && state !== null && state !== prior.state) {
          throw new JournalError("sticky_state");
        }
        const after = nextAwaitingReceipt(sent, outcome, prior.awaitingReceipt ?? null);
        const acked = ackedRevision(outcome);
        const settles = acked !== null && after === null && stored !== undefined;
        const remaining = settles ? rows.filter((row) => row.localSeq > sent.localSeq) : rows;
        if (state === "SYNCED" && (!settles || remaining.length > 0)) {
          throw new JournalError("unconfirmed_sync");
        }
        // After the recorder stopped, the text on the device is not covered by
        // evidence on the server (I5): it stays saved on the device.
        const recorded = state === "SYNCED" && prior.evidenceStopped !== undefined ? "LOCAL_DURABLE" : state;
        const meta: SyncMeta = { ...prior, state: recorded ?? prior.state };
        if (after) meta.awaitingReceipt = after;
        else delete meta.awaitingReceipt;
        // WEB-429-SYNC: the server's wait goes with this answer; any other answer ends it.
        const wait = outcome?.status === "rate_limited" ? storedWait(outcome.wait) : null;
        if (wait) meta.serverWait = wait;
        else delete meta.serverWait;
        if (prior.evidenceHead !== undefined && meta.state === "CONFLICT" && outcome?.status === "stale_base") {
          meta.conflictRevision = Math.max(prior.conflictRevision ?? 0, outcome.currentRevision);
        }
        delete meta.refusedLocalSeq;
        if (prior.evidenceHead !== undefined && meta.state === "ERROR" && !after &&
            FINAL_REFUSALS.has(outcome?.status)) {
          meta.refusedLocalSeq = sent.localSeq;
        }
        // The head moves only with the verified receipt of the stored row, in
        // the transaction that deletes it.
        if (settles && stored.tx.kind === "EVIDENCE_SEGMENT") {
          meta.evidenceHead = { segmentHash: stored.tx.segmentHash, lastSequenceTo: stored.tx.sequenceTo };
          const intent = await this.db.restoreIntents.get([documentId, stored.tx.segmentHash]);
          if (intent !== undefined) {
            if (!wellFormedRestore(documentId, intent) || intent.confirmedRevision !== null ||
                intent.fromRevision > stored.tx.baseRevision || intent.fromRevision >= acked) {
              throw new JournalError("incomplete_store");
            }
            // This branch is reached only by the existing verified-receipt path. No unsigned,
            // refused, stale or later segment's answer can create an annotation target.
            await this.db.restoreIntents.put({ ...intent, confirmedRevision: acked });
          }
        }
        if (settles) {
          await this.db.pending.bulkDelete(
            rows.filter((row) => row.localSeq <= sent.localSeq)
              .map((row): [string, number] => [documentId, row.localSeq]),
          );
          if (acked > snapshot.revision) await this.db.snapshots.put({ ...snapshot, revision: acked });
        }
        await this.db.meta.put(meta);
        return { meta, pending: remaining as PendingTransaction<T>[], ackedRevision: settles ? acked : null };
      },
    ));
  }

  private readForAnswer(documentId: string) {
    return this.readSendState(documentId, this.db.snapshots.get(documentId));
  }

  /** Fence and consistency checks shared by the send bookkeeping. */
  private async readSendState<T extends JournalSnapshot<VersionedDocument> | number>(
    documentId: string, snapshotRead: Promise<T | undefined>,
  ): Promise<{
    prior: SyncMeta; snapshot: T; rows: QueuedRow[];
  }> {
    const [logoutFence, prior, snapshot, rows] = await Promise.all([
      this.db.control.get("logout"),
      this.db.meta.get(documentId),
      snapshotRead,
      this.db.pending.where("documentId").equals(documentId).sortBy("localSeq"),
    ]);
    if (logoutFence) throw new JournalError("logout_in_progress");
    assertConsistent(documentId, prior, snapshot, rows);
    if (!prior || !snapshot) throw new JournalError("not_queued");
    return { prior, snapshot, rows };
  }

  /**
   * Puts `rewritten` (`rewriteQueuedSegments`) in the place of the last rows of the queue, in ONE transaction: the same
   * rows in the same order, whose old form the server refuses for good. The text on the device is not touched: a row
   * keeps its document, base, event numbers, resolution and time, and only its segment, hash and key are new. The rows
   * must be exactly those the caller read (`expectedLocalSeq`, the old hashes), each chained to the one before. A hold
   * or a restore label moves off the old key; `localSeq` moves on, so a stale tab's write fails.
   * The caller knows from the server's open answer that none of these rows was accepted.
   */
  async replaceQueuedSegments(
    documentId: string, rewritten: readonly { was: string; bytes: Uint8Array; sha256: string; origins: readonly (readonly number[])[] }[],
    expectedLocalSeq: number, work: VerifiedWorkOpening,
  ): Promise<SyncMeta> {
    if (!validDocumentId(documentId) || !validSeq(expectedLocalSeq) || rewritten.length === 0) throw new JournalError("invalid_input");
    // Verified before the transaction (I6), over the stored document and times; the transaction checks they still stand.
    const queue = (await this.readEvidence(documentId, work)).pending.slice(-rewritten.length);
    if (queue.length !== rewritten.length) throw new JournalError("not_queued");
    const timings = await this.whileUsable(() => this.db.timings.bulkGet(rewritten.map(({ was }) => was)));
    const verified = await Promise.all(rewritten.map(async ({ was, bytes, sha256, origins }, index) => {
      const { tx } = queue[index]!;
      const timing = timings[index];
      if (tx.segmentHash !== was || timing?.documentId !== documentId || timing.events.length !== origins.length) throw new JournalError("not_queued");
      const next = await verifySegment(documentId, {
        bytes, sha256, document: tx.document,
        timing: {
          segmentHash: sha256, sequenceFrom: timing.sequenceFrom,
          events: timing.events.map(({ sequence, stepOffsetsMs }, event) => (
            { sequence, stepOffsetsMs: origins[event]!.map((step) => stepOffsetsMs[step]!) })),
        },
      }, tx.createdAt, work);
      if (next.tx.sequenceFrom !== tx.sequenceFrom || next.tx.sequenceTo !== tx.sequenceTo) throw new JournalError("chain_broken");
      return next;
    }));
    return this.whileUsable(() => this.db.transaction(
      "rw", [this.db.snapshots, this.db.pending, this.db.meta, this.db.control, this.db.timings, this.db.restoreIntents],
      async () => {
        const { prior, rows, localSeq } = await this.readForWrite(documentId, expectedLocalSeq, null, true);
        const from = rows.length - verified.length;
        let head = from > 0 ? (rows[from - 1]!.tx as EvidenceSegmentTransaction).segmentHash : prior!.evidenceHead!.segmentHash;
        const meta: SyncMeta = { ...prior!, localSeq, state: "LOCAL_DURABLE" };
        delete meta.refusedLocalSeq;
        for (const [index, next] of verified.entries()) {
          const row = rows[from + index] as PendingTransaction<EvidenceSegmentTransaction> | undefined;
          if (row?.tx.segmentHash !== rewritten[index]!.was) throw new JournalError("not_queued");
          if (next.predecessor !== head) throw new JournalError("chain_broken");
          head = next.tx.segmentHash;
          if (meta.awaitingReceipt && sameRow(meta.awaitingReceipt, row)) delete meta.awaitingReceipt;
          const intent = await this.db.restoreIntents.get([documentId, row.tx.segmentHash]);
          if (intent !== undefined) {
            if (!wellFormedRestore(documentId, intent) || intent.confirmedRevision !== null) throw new JournalError("incomplete_store");
            await this.db.restoreIntents.delete([documentId, row.tx.segmentHash]);
            await this.db.restoreIntents.add({ ...intent, segmentHash: head });
          }
          await this.db.pending.put({ ...row, tx: { ...row.tx, ...next.tx } });
          await this.db.timings.delete(row.tx.segmentHash);
          await this.db.timings.put(next.timing);
        }
        await this.db.meta.put(meta);
        return meta;
      },
    ));
  }

  /**
   * F-8 3d-2b: the one way out for a document with evidence that is in
   * CONFLICT or RECOVERY_REQUIRED, or whose recorder stopped once every
   * queued row has drained or was refused (ERROR). In CONFLICT the server's
   * version must reach the revision the refusal named. Its local text cannot be committed on top of the
   * server's version (there is no evidence for it there), so the author takes
   * the server's version and the local text is kept as a copy until the
   * author lets it go (owner decision #476 c.6385940910). In ONE transaction:
   * the copy, every row of the document dropped, the snapshot, revision and
   * head of the server, no hold, no stop, a new `localSeq` (a stale tab's
   * write fails) and the state the decision reaches (`states.ts`).
   * `confirmed` must be true whenever a row other than the held one is
   * dropped (#166), and for a stopped document, whose text is replaced.
   * `keep` (ED-POB-16) is the text the author keeps over this version; it is
   * written with the copy, so the choice is not lost with the page (`readKept`).
   * `decided: "refused"` (OPORAVAK-SLANJA) is the author's decision about a text whose oldest owed
   * row the server refused for good; it always needs `confirmed`. A text kept after a refusal or a stop is marked `stepsNotReceived`.
   */
  async adoptServerEvidence(
    documentId: string, opened: EvidenceOpening, confirmed: boolean, decidedAt: string, expectedLocalSeq: number, work?: VerifiedWorkOpening,
    keep?: Omit<KeptText<VersionedDocument>, "revision" | "stepsNotReceived" | "interruption">, decided?: "refused",
  ): Promise<SyncMeta> {
    if (!validDocumentId(documentId) || !canonicalUtc(decidedAt) || !validSeq(expectedLocalSeq) ||
        (keep?.over !== undefined && !validSeq(keep.over))) {
      throw new JournalError("invalid_input");
    }
    const opening = await verifyOpening(documentId, opened, work);
    // A text equal to the server's is in the work already, so nothing is owed for it.
    const owed = keep && canonicalizeJcs(keep.document) !== canonicalizeJcs(opening.document) ? keep : null;
    return this.whileUsable(() => this.db.transaction(
      "rw", [this.db.snapshots, this.db.pending, this.db.meta, this.db.control, this.db.salvage, this.db.works, this.db.restoreIntents, ...Object.keys(UNSENT_STORES)],
      async (tx) => {
        // A recovery awaits helpers and WebCrypto. Keep every mutation on
        // this transaction even when the ambient Dexie context changes.
        const tables = rows(tx);
        const { prior, snapshot, rows: pending } = await this.readForAnswer(documentId);
        assertWorkSchema(documentId, snapshot.document, work);
        assertWorkSchema(documentId, keep?.document, work);
        if (prior.evidenceHead === undefined || pending.some((row) => !isSegmentRow(row))) {
          throw new JournalError("mixed_queue");
        }
        // A stopped document owes nothing, or the server refused its oldest
        // owed row for good and nothing is held.
        const refused = prior.awaitingReceipt === undefined && (prior.state === "ERROR" || decided === "refused") &&
          prior.refusedLocalSeq !== undefined && prior.refusedLocalSeq === pending[0]?.localSeq;
        const stopped = prior.evidenceStopped !== undefined && (pending.length === 0 || refused);
        const undelivered = stopped || (refused && decided === "refused");
        if (!sticky(prior.state) && !undelivered) throw new JournalError("not_in_recovery");
        if (expectedLocalSeq !== prior.localSeq) throw new JournalError("stale_local_sequence");
        if (prior.localSeq === Number.MAX_SAFE_INTEGER) throw new JournalError("sequence_exhausted");
        if (opening.currentRevision < Math.max(snapshot.revision, prior.conflictRevision ?? 0) ||
            opening.lastSequenceTo < prior.evidenceHead.lastSequenceTo) {
          throw new JournalError("invalid_input");
        }
        const held = prior.awaitingReceipt ?? null;
        // Text written after the recorder stopped is replaced only on the author's word.
        if (confirmed !== true && (prior.evidenceStopped !== undefined || undelivered || adoptDiscardsNewerRows(pending, documentId, held))) {
          throw new JournalError("confirmation_required");
        }
        // A dropped row that carries the mark hands it to the text kept in its place.
        const unreceived = undelivered || prior.evidenceStopped !== undefined || prior.stepsNotReceived === true ||
          pending.some(({ tx }) => tx.kind === "EVIDENCE_SEGMENT" && tx.stepsNotReceived === true);
        const reached = prior.state === "CONFLICT"
          ? syncReducer(prior.state, { type: "CONFLICT_RESOLVED", via: "discard" })
          : prior.state === "RECOVERY_REQUIRED"
            ? syncReducer(prior.state, { type: "RECOVERED", via: "adopt-server" })
            // Every row was acknowledged with a verified receipt; what is left
            // is the server's version.
            : "SYNCED";
        await tables.salvage.add({
          documentId, document: snapshot.document,
          cause: sticky(prior.state) ? prior.state as SalvageCopy["cause"] : stopped ? "EVIDENCE_STOPPED" : "REFUSED",
          ...(prior.evidenceStopped ? { evidenceStopped: prior.evidenceStopped } : {}),
          localSeq: prior.localSeq, decidedAt,
          ...(owed ? { keep: {
            document: owed.document, revision: opening.currentRevision, ...(owed.over === undefined ? {} : { over: owed.over }),
            ...(unreceived ? { stepsNotReceived: true as const } : {}),
            ...(unreceived && droppedOffline(prior, pending) ? { interruption: "offline" as const } : {}),
          } } : {}),
          ...(keep ? { kept: true as const } : {}),
        });
        // IP-5, attack 22: the work is written by one again. The copy above may miss the last second of what never went out.
        await this.giveBackRows(tx, documentId, prior.localSeq, decidedAt);
        await tables.pending.bulkDelete(pending.map((row): [string, number] => [documentId, row.localSeq]));
        // The authorized recovery discards these unconfirmed segments and their labels together.
        // Earlier confirmed restores remain owed even when the author takes a newer server head.
        for (const row of pending) {
          if (row.tx.kind !== "EVIDENCE_SEGMENT") continue;
          const intent = await tables.restoreIntents.get([documentId, row.tx.segmentHash]);
          if (intent === undefined) continue;
          if (!wellFormedRestore(documentId, intent) || intent.confirmedRevision !== null) throw new JournalError("incomplete_store");
          await tables.restoreIntents.delete([documentId, row.tx.segmentHash]);
        }
        await tables.snapshots.put({
          documentId, revision: opening.currentRevision, document: opening.document, savedAt: decidedAt,
        });
        const meta: SyncMeta = {
          documentId, localSeq: prior.localSeq + 1, state: reached,
          evidenceHead: { segmentHash: opening.headSegmentHash, lastSequenceTo: opening.lastSequenceTo },
          evidenceProfileId: opening.evidenceProfileId,
        };
        await tables.meta.put(meta);
        if (work) await tables.works.put(storedOpening(documentId, opening, work, decidedAt));
        return meta;
      },
    ));
  }

  /**
   * PIL-K-V3-BEZ-MREZE: the work's verified opening, read from this device
   * alone, so a work whose journal holds it only under that opening (v3)
   * opens again without a network. The stored answer is verified again from
   * its bytes (`verifyWorkOpening`: their hash, the revision zero proof), and
   * it must still describe the record beside it: the same schema, a revision
   * and a head the record has not fallen behind, the same profile. Any
   * mismatch, damage or absence (a record made before version 5, a v1 work)
   * is null: the caller opens nothing. The server's answer, once it comes,
   * takes the place of this one.
   */
  async readVerifiedWork(documentId: string): Promise<VerifiedWorkOpening | null> {
    if (!validDocumentId(documentId)) throw new JournalError("invalid_input");
    const { row, snapshot, meta } = await this.whileUsable(() =>
      this.db.transaction("r", this.db.works, this.db.snapshots, this.db.meta, async () => {
        const [row, snapshot, meta] = await Promise.all([
          this.db.works.get(documentId), this.db.snapshots.get(documentId), this.db.meta.get(documentId),
        ]);
        return { row, snapshot, meta };
      }));
    // Web Crypto runs after the transaction (I6).
    if (!wellFormedOpening(documentId, row) || !snapshot || !meta?.evidenceHead ||
        snapshot.document?.schemaVersion !== row.schemaVersion ||
        isSlidesDocument(snapshot.document) !== (row.documentKind === "slides") ||
        isSheetDocument(snapshot.document) !== (row.documentKind === "spreadsheet") || !validSeq(snapshot.revision) ||
        snapshot.revision < row.currentRevision || !validSeq(meta.evidenceHead.lastSequenceTo) ||
        meta.evidenceHead.lastSequenceTo < row.lastSequenceTo || meta.evidenceProfileId !== row.evidenceProfileId) {
      return null;
    }
    try {
      const work = await verifyWorkOpening(documentId, {
        documentId, currentRevision: row.currentRevision, documentHash: row.documentHash,
        headSegmentHash: row.headSegmentHash, lastSequenceTo: row.lastSequenceTo,
        document: new Uint8Array(row.document), evidenceProfileId: row.evidenceProfileId,
        ...(row.documentKind === "slides" ? { documentKind: "slides" as const } : {}),
        ...(row.documentKind === "spreadsheet" ? { documentKind: "spreadsheet" as const } : {}),
      }, { documentId, sha256: row.revisionZeroHash });
      return work && work.schemaVersion === row.schemaVersion && work.documentKind === row.documentKind && work.revision === row.currentRevision &&
        work.snapshotSha256 === row.documentHash ? work : null;
    } catch {
      return null;
    }
  }

  /**
   * ED-POB-16: the text the author kept over the version taken, while it is not in the work yet; else null. A v3 (or
   * later) work's only under its verified opening, as every read of its text.
   */
  async readKept(documentId: string, work?: VerifiedWorkOpening): Promise<KeptText<VersionedDocument> | null> {
    if (!validDocumentId(documentId)) throw new JournalError("invalid_input");
    return this.whileUsable(() => this.db.transaction("r", this.db.salvage, this.db.meta, this.db.pending, async () => {
      const [copies, meta, pending] = await Promise.all([
        this.db.salvage.where("documentId").equals(documentId).toArray(), this.db.meta.get(documentId),
        this.db.pending.where("documentId").equals(documentId).count(),
      ]);
      const keep = owedKeep(copies, meta, pending);
      assertWorkSchema(documentId, keep?.document, work);
      return keep;
    }));
  }

  /**
   * ED-POB-16: the server moved past the version the author decided about before the kept text went over it. The text
   * is the document's again, in CONFLICT with `currentRevision`, so the author decides about the version they have not
   * seen. In one transaction; the sequence moves on, so the earlier choice is settled and a stale tab's write fails.
   */
  async reopenConflict(documentId: string, currentRevision: number, reopenedAt: string, work?: VerifiedWorkOpening): Promise<SyncMeta> {
    if (!validDocumentId(documentId) || !validSeq(currentRevision, 1) || !canonicalUtc(reopenedAt)) throw new JournalError("invalid_input");
    return this.whileUsable(() => this.db.transaction(
      "rw", [this.db.snapshots, this.db.pending, this.db.meta, this.db.control, this.db.salvage],
      async () => {
        const { prior, rows } = await this.readForAnswer(documentId);
        const keep = owedKeep(await this.db.salvage.where("documentId").equals(documentId).toArray(), prior, rows.length);
        if (!keep) throw new JournalError("not_queued");
        assertWorkSchema(documentId, keep.document, work);
        if (currentRevision <= keep.revision) throw new JournalError("invalid_input");
        if (prior.localSeq === Number.MAX_SAFE_INTEGER) throw new JournalError("sequence_exhausted");
        const meta: SyncMeta = { ...prior, localSeq: prior.localSeq + 1, state: "CONFLICT", conflictRevision: currentRevision,
          ...(keep.stepsNotReceived ? { stepsNotReceived: true } : {}), ...(keep.interruption ? { interruption: keep.interruption } : {}) };
        await this.db.snapshots.put({ documentId, revision: keep.over ?? keep.revision, document: keep.document, savedAt: reopenedAt });
        await this.db.meta.put(meta);
        return meta;
      },
    ));
  }

  /** The copies kept for `documentId`, newest first; for a `submitted` work with the kept text the server did not receive. */
  async readSalvage(documentId: string): Promise<SalvageCopy[]>;
  async readSalvage(documentId: string, work: VerifiedWorkOpening | undefined, submitted?: boolean): Promise<SalvageCopy<VersionedDocument>[]>;
  async readSalvage(documentId: string, work?: VerifiedWorkOpening, submitted = false): Promise<SalvageCopy<VersionedDocument>[]> {
    if (!validDocumentId(documentId)) throw new JournalError("invalid_input");
    return this.whileUsable(() => this.db.transaction("r", this.db.salvage, this.db.meta, this.db.snapshots, async () => {
      const copies = await this.db.salvage.where("documentId").equals(documentId).toArray();
      const late = submitted ? unreceivedKeep(copies, await this.db.meta.get(documentId), await this.db.snapshots.get(documentId)) : null;
      for (const copy of copies) {
        if (copy.id === late?.id) copy.unreceived = late?.document;
        assertWorkSchema(documentId, copy.document, work);
        assertWorkSchema(documentId, copy.unreceived, work);
      }
      return (copies as SalvageCopy<VersionedDocument>[]).sort((a, b) => b.id - a.id);
    }));
  }

  /**
   * Deletes one copy, only on the author's explicit action: the text went
   * back into the work through the editor, or the author discarded it.
   */
  async releaseSalvage(documentId: string, id: number): Promise<void> {
    if (!validDocumentId(documentId) || !validSeq(id, 1)) throw new JournalError("invalid_input");
    return this.whileUsable(() => this.db.transaction("rw", [...UNSENT_SCOPE], async (tx) => {
      if (await rows(tx).control.get("logout")) throw new JournalError("logout_in_progress");
      const copy = await rows(tx).salvage.get(id);
      if (copy?.documentId !== documentId) throw new JournalError("not_queued");
      await rows(tx).salvage.delete(id);
      // IP-5: the last returned text may have been all the old record was covered for.
      const [work, meta] = await Promise.all([tx.table<unknown>("unsentWorks").get(documentId), rows(tx).meta.get(documentId)]);
      if (!isUnsentWork(work) || work.count > 0 || !meta || work.cover?.localSeq !== meta.localSeq || (await returnedCopies(tx, documentId)).length > 0) return;
      await this.settleRecord(tx, documentId, work, undefined, meta, (await rows(tx).snapshots.get(documentId))!.savedAt);
      await tx.table("unsentWorks").put({ ...work, stamp: work.stamp + 1, cover: null });
    }));
  }

  private async submissionDiscardState(tx: Transaction, documentId: string) {
    const [snapshot, meta, pending, restores, unsent] = await Promise.all([
      rows(tx).snapshots.get(documentId),
      rows(tx).meta.get(documentId),
      rows(tx).pending.where("documentId").equals(documentId).toArray(),
      rows(tx).restoreIntents.where("documentId").equals(documentId).toArray(),
      readUnsentRows(tx, documentId),
    ]);
    const count = pending.length + restores.filter((intent) => intent.confirmedRevision !== null).length;
    // The F-154 prompt counts this queue, not changes in a separate unsent record.
    if (!snapshot || !meta || count === 0 || unsent.rows.length > 0 || unsent.shipment !== null ||
        (unsent.work !== undefined && (!isUnsentWork(unsent.work) || unsent.work.count !== 0))) return null;

    // Include the complete local text and queue. A count or base revision alone can
    // be unchanged after a local edit or a queue rewrite.
    const stamp = JSON.stringify([snapshot, meta.localSeq, pending, restores, unsent.work, unsent.base],
      (_, value: unknown) => value instanceof Uint8Array ? Array.from(value) : value);
    return { count, stamp };
  }

  /** Captures the exact local changes the author can explicitly discard from this dialog. */
  async prepareSubmissionDiscard(documentId: string): Promise<PreparedSubmissionDiscard | null> {
    if (!validDocumentId(documentId)) throw new JournalError("invalid_input");
    const shown = await this.whileUsable(() => this.db.transaction(
      "r", [this.db.pending, this.db.snapshots, this.db.meta, this.db.restoreIntents, this.db.control, ...Object.keys(UNSENT_STORES)],
      async (tx) => {
        if (await rows(tx).control.get("logout")) throw new JournalError("logout_in_progress");
        return this.submissionDiscardState(tx, documentId);
      },
    ));
    if (!shown) return null;
    return {
      count: shown.count,
      discard: (current) => this.discardAfterSubmission(documentId, { stamp: shown.stamp, current }),
    };
  }

  /**
   * Deletes what this device holds of `documentId` after its submission
   * (F-154, owner decision 1.3): the owed rows, the local text, its meta and
   * step times, in one transaction. Only on the author's explicit second click,
   * and only for a document whose submission the server confirmed in this page
   * session (the caller's rule); sign-out itself never calls it (D-118).
   * Copies kept outside the work and every other document stay as they are;
   * a copy only loses its settled choice (`keep`), because the sequence that
   * settled it starts again when the work goes on (ED-POB-16). A kept text the
   * server did not receive stays with its copy (`unreceived`) as the author chose
   * it; what was written after that choice is deleted with the rest.
   */
  async discardAfterSubmission(documentId: string, shown?: { stamp: string; current: () => boolean }): Promise<void> {
    if (!validDocumentId(documentId)) throw new JournalError("invalid_input");
    return this.whileUsable(() => this.db.transaction(
      "rw", [this.db.pending, this.db.snapshots, this.db.meta, this.db.timings, this.db.control, this.db.works, this.db.restoreIntents, this.db.salvage, ...Object.keys(UNSENT_STORES)],
      async (tx) => {
        if (await rows(tx).control.get("logout")) throw new JournalError("logout_in_progress");
        if (shown && (!shown.current() || (await this.submissionDiscardState(tx, documentId))?.stamp !== shown.stamp)) {
          throw new JournalError("confirmation_required");
        }
        await deleteUnsentRows(tx, documentId);
        const own = rows(tx).salvage.where("documentId").equals(documentId);
        const late = unreceivedKeep(await own.toArray(), await rows(tx).meta.get(documentId), await rows(tx).snapshots.get(documentId));
        await own.modify((copy) => {
          if (copy.keep !== undefined && copy.id === late?.id) copy.unreceived = copy.keep.document;
          if (copy.keep !== undefined) copy.kept = true;
          delete copy.keep;
        });
        await rows(tx).pending.where("documentId").equals(documentId).delete();
        await rows(tx).restoreIntents.where("documentId").equals(documentId).delete();
        await rows(tx).works.delete(documentId);
        await rows(tx).timings.where("documentId").equals(documentId).delete();
        await rows(tx).snapshots.delete(documentId);
        await rows(tx).meta.delete(documentId);
        if (shown && !shown.current()) throw new JournalError("confirmation_required");
      },
    ));
  }

  /**
   * IP-5: opens the record of a work several people write. With nothing unsent it starts from the single writer record,
   * which then is the server's document; that record must owe nothing and never have stopped (`queue_not_empty`,
   * `evidence_stopped`: today's ways out come first). With something unsent it is given as it was kept, and `since` says
   * what the old app did meanwhile; nothing is ever deleted here.
   */
  async openUnsent(documentId: string, openedAt: string): Promise<UnsentOpened> {
    if (!validDocumentId(documentId) || !canonicalUtc(openedAt)) throw new JournalError("invalid_input");
    // Hashes are made outside transactions (I6): the record is read, hashed, and taken only if it is still the same.
    const { snapshot } = await this.readAny(documentId);
    const canonical = snapshot && canonicalizeJcs(snapshot.document as unknown as JcsJsonValue);
    const bytes = canonical === null ? null : new TextEncoder().encode(canonical);
    const sha256 = canonical === null ? null : await sha256WebCrypto(canonical);
    const opened = await this.whileUsable(() => this.db.transaction("rw", [...UNSENT_SCOPE], async (tx): Promise<UnsentOpened> => {
      if (await rows(tx).control.get("logout")) throw new JournalError("logout_in_progress");
      const [kept, meta, now, owed, copies] = await Promise.all([
        readUnsentRows(tx, documentId), rows(tx).meta.get(documentId), rows(tx).snapshots.get(documentId),
        rows(tx).pending.where("documentId").equals(documentId).count(), returnedCopies(tx, documentId),
      ]);
      const old = isUnsentWork(kept.work) ? kept.work : null;
      const empty = kept.rows.length === 0 && kept.shipment === null && (kept.work === undefined || old?.count === 0);
      const ours = old?.cover != null && old.cover.localSeq === meta?.localSeq;
      const wroteOn = old?.cover != null && meta?.evidenceStopped !== undefined && meta.evidenceHead?.segmentHash === old.head.segmentHash;
      // While this app covers the record, that record's text is the sheet's and not the confirmed document.
      if (empty && meta && !ours && !wroteOn) {
        if (!meta.evidenceHead || !now || !bytes) throw new JournalError("incomplete_store");
        const version = now.document.schemaVersion as number;
        if ((version !== 4 && version !== 5) || isSlidesDocument(now.document) || isSheetDocument(now.document)) throw new JournalError("invalid_input");
        if (owed > 0) throw new JournalError("queue_not_empty");
        if (sticky(meta.state)) throw new JournalError("sticky_state");
        if (meta.evidenceStopped !== undefined) throw new JournalError("evidence_stopped");
        if (now.savedAt !== snapshot!.savedAt || now.revision !== snapshot!.revision) throw new JournalError("stale_local_sequence");
        const record = copies.length > 0 ? coveredMeta(meta, meta.evidenceHead) : meta;
        if (record !== meta) await rows(tx).meta.put(record);
        const work: UnsentWork = {
          documentId, schemaVersion: version, stamp: (old?.stamp ?? 0) + 1, revision: now.revision, head: meta.evidenceHead, sha256: sha256!,
          count: 0, part: old?.part ?? 0, refused: null, stale: false, cover: record !== meta ? { localSeq: record.localSeq } : null,
        };
        await tx.table("unsentWorks").put(work);
        await tx.table("unsentBases").put({ documentId, document: bytes });
        return { work, base: bytes, changes: [], shipment: null, since: "same" };
      }
      // Rows without their work's row, or with one that cannot be read: only their words are left.
      const work: UnsentWork = old ?? {
        documentId, schemaVersion: 5, stamp: 0, revision: 0, head: { segmentHash: null, lastSequenceTo: 0 }, sha256: "", count: 0, part: 0, refused: null, stale: false, cover: null,
      };
      const { changes, whole } = changesOf(work, kept.rows);
      const since: UnsentSince = !old || kept.base === null || (kept.shipment !== null && !whole) ? "damaged"
        : meta === undefined ? "discarded"
        : ours ? "same" : wroteOn ? "wrote" : "adopted";
      if (since === "wrote") {
        // Its text is not among these changes and has no evidence: a copy, before this app writes over it.
        await rows(tx).salvage.add({ documentId, document: now!.document, cause: "EVIDENCE_STOPPED", evidenceStopped: "gap", localSeq: meta!.localSeq, decidedAt: openedAt });
        work.cover = { localSeq: meta!.localSeq };
        await tx.table("unsentWorks").put(work);
      } else if (since === "same" && empty && copies.length === 0) {
        // Only returned text was left, and the author let the copy go through the old app.
        await this.settleRecord(tx, documentId, work, kept.base!, meta!, openedAt);
        work.cover = null;
        await tx.table("unsentWorks").put(work);
      }
      return { work, base: kept.base, changes, shipment: kept.shipment, since };
    }));
    if (opened.since !== "damaged" && (await sha256WebCrypto(new TextDecoder().decode(opened.base!))) !== opened.work.sha256) return { ...opened, base: null, since: "damaged" };
    return opened;
  }

  /**
   * IP-5: every step of writing together, each in ONE transaction (plan IP-5, 1 to 4): the changes from `from` on, the
   * shipment, the confirmed document when it moved, what left the sheet, and the old record that covers them. The cover is
   * lifted in the same transaction in which the last of them goes.
   */
  async writeUnsent(documentId: string, write: UnsentWrite, savedAt: string): Promise<UnsentWork> {
    if (!validDocumentId(documentId) || !canonicalUtc(savedAt) || !validSeq(write.from)) throw new JournalError("invalid_input");
    return this.whileUsable(() => this.db.transaction("rw", [...UNSENT_SCOPE], async (tx) => {
      const [fence, old, meta, snapshot] = await Promise.all([
        rows(tx).control.get("logout"), tx.table<unknown>("unsentWorks").get(documentId), rows(tx).meta.get(documentId), rows(tx).snapshots.get(documentId),
      ]);
      if (fence) throw new JournalError("logout_in_progress");
      if (!isUnsentWork(old) || !meta || !snapshot) throw new JournalError("incomplete_store");
      if (old.stamp !== write.stamp || write.from > old.count || (old.cover !== null && old.cover.localSeq !== meta.localSeq)) throw new JournalError("stale_local_sequence");
      if (meta.localSeq === Number.MAX_SAFE_INTEGER) throw new JournalError("sequence_exhausted");
      const work = await putUnsentRows(tx, old, write);
      await keepReturned(tx, documentId, write.returned, old.schemaVersion, meta.localSeq, savedAt);
      const holds = work.count > 0 || write.shipment !== null || (await returnedCopies(tx, documentId)).length > 0;
      if (holds) {
        if (old.cover === null) {
          if (write.text === undefined) throw new JournalError("invalid_input");
          // The single writer record moved under this tab: what waits here stands on another document.
          if (snapshot.revision !== old.revision || meta.evidenceStopped !== undefined || meta.evidenceHead?.segmentHash !== old.head.segmentHash ||
              (await rows(tx).pending.where("documentId").equals(documentId).count()) > 0) throw new JournalError("stale_local_sequence");
        }
        if (old.cover === null || write.text || write.base) {
          await rows(tx).snapshots.put({ documentId, revision: work.revision, document: write.text ?? snapshot.document, savedAt });
          const covered = coveredMeta(meta, work.head);
          await rows(tx).meta.put(covered);
          work.cover = { localSeq: covered.localSeq };
        }
      } else if (old.cover !== null || write.base) {
        await this.settleRecord(tx, documentId, work, write.base?.document, meta, savedAt);
        work.cover = null;
      }
      await tx.table("unsentWorks").put(work);
      return work;
    }));
  }

  /** The old record becomes what it is for any confirmed work: the server's document and head, nothing owed. */
  private async settleRecord(tx: Transaction, documentId: string, work: UnsentWork, bytes: Uint8Array | undefined, meta: SyncMeta, savedAt: string): Promise<void> {
    const document = bytes ?? (await tx.table<{ document: Uint8Array }>("unsentBases").get(documentId))!.document;
    await rows(tx).snapshots.put({ documentId, revision: work.revision, document: JSON.parse(new TextDecoder().decode(document)) as VersionedDocument, savedAt });
    await rows(tx).meta.put(settledMeta(meta, work.head));
  }

  /** The text that left the sheet and that the author has not taken yet, oldest first. */
  async readReturned(documentId: string): Promise<ReturnedCopy[]> {
    if (!validDocumentId(documentId)) throw new JournalError("invalid_input");
    return this.whileUsable(() => this.db.transaction("r", this.db.salvage, (tx) => returnedCopies(tx, documentId)));
  }

  /**
   * Everything unsent becomes returned text, in one transaction: after the old app took the server's version or threw the
   * record away, or when the rows are damaged. The old record stays as it is.
   */
  async giveBackUnsent(documentId: string, at: string): Promise<void> {
    if (!validDocumentId(documentId) || !canonicalUtc(at)) throw new JournalError("invalid_input");
    await this.whileUsable(() => this.db.transaction("rw", [...UNSENT_SCOPE], async (tx) => {
      if (await rows(tx).control.get("logout")) throw new JournalError("logout_in_progress");
      await this.giveBackRows(tx, documentId, (await rows(tx).meta.get(documentId))?.localSeq ?? 0, at);
    }));
  }

  private async giveBackRows(tx: Transaction, documentId: string, localSeq: number, at: string): Promise<void> {
    const { work, rows } = await readUnsentRows(tx, documentId);
    if (work === undefined && rows.length === 0) return;
    const old = isUnsentWork(work) ? work : null;
    const { changes } = changesOf(old ?? ({ count: 0 } as UnsentWork), rows);
    await keepReturned(tx, documentId, wordsOf(changes), old?.schemaVersion ?? 5, localSeq, at);
    await deleteUnsentRows(tx, documentId);
  }

  close(): void {
    this.db.close();
  }

  /**
   * Refuse destructive logout whenever this scope holds work not proven SYNCED.
   * F-5 still must coordinate across tabs and only invoke deletion after a
   * verified signed receipt and explicit user flow; this check alone is not
   * a cross-tab session lock or a server-ACK implementation.
   */
  async destroyForLogout(): Promise<void> {
    if (this.logout === "destroyed") return;
    // Another tab owns that logout; re-opening here would re-create the store.
    if (this.db.deletedElsewhere) throw new JournalError("logout_in_progress");
    // Concurrent calls, and calls made while a deletion is still queued in the
    // browser, join the run in flight instead of starting a second one.
    if (!this.deletion) {
      const run = this.fenceAndDelete();
      const done = () => {
        if (this.deletion === run) { this.deletion = null; this.deletionBlocked = false; }
      };
      run.then(done, done);
      this.deletion = run;
    }
    try {
      return await this.settleDeletion(this.deletion);
    } catch (error) {
      throw this.failure(error, this.db.deletedElsewhere);
    }
  }

  private async fenceAndDelete(): Promise<void> {
    // Dexie closes the connection before deleting, so a retry after a failed
    // deletion starts from a closed connection and must open it again.
    if (this.logout === "fenced" && !this.db.isOpen()) await this.db.open();
    // One readwrite transaction checks pending work and permanently fences
    // concurrent writers BEFORE async database deletion. If deletion fails,
    // the fence remains and retrying this operation is safe, on this instance
    // or a new one.
    await this.db.transaction(
      "rw", [this.db.pending, this.db.snapshots, this.db.meta, this.db.control, this.db.salvage, this.db.restoreIntents, ...Object.keys(UNSENT_STORES)],
      async (tx) => {
        const [rows, snapshots, metas, copies, intents, works, changes, shipments] = await Promise.all([
          this.db.pending.toArray(), this.db.snapshots.toArray(), this.db.meta.toArray(), this.db.salvage.count(), this.db.restoreIntents.toArray(),
          tx.table("unsentWorks").toArray(), tx.table("unsentChanges").toArray(), tx.table("unsentShipments").count(),
        ]);
        // A row nobody can read holds the sign-out like one that waits.
        const pending = rows.length + heldRestoreIntents(intents, rows) + (unsentWorksHeld(works, changes, shipments) ?? 1);
        if (holdsUnsynced(pending, copies, snapshots, metas)) throw new JournalError("unsynced_work");
        await this.db.control.put({ key: "logout", state: "closing" });
      },
    );
    this.logout = "fenced";
    await this.db.delete();
    this.logout = "destroyed";
  }

  /**
   * Waits for the deletion, but not forever: if another connection ignores
   * `versionchange` (a suspended tab, another module) the browser reports the
   * request as blocked and never settles it. After the grace period this
   * rejects with `logout_blocked`. The fence stays, the request stays queued
   * and completes when the blocker goes away; calling again re-attaches.
   */
  private async settleDeletion(deletion: Promise<void>): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      timer ??= setTimeout(() => rejectBlocked(new JournalError("logout_blocked")), this.blockedTimeoutMs);
    };
    let rejectBlocked!: (error: JournalError) => void;
    const blocked = new Promise<never>((_, reject) => { rejectBlocked = reject; });
    // Every concurrent caller waits with its own timer.
    this.blockedListeners.add(arm);
    if (this.deletionBlocked) arm();
    try {
      await Promise.race([deletion, blocked]);
    } finally {
      clearTimeout(timer);
      this.blockedListeners.delete(arm);
    }
  }
}
