/**
 * Row shapes for the local durable journal (F1-3a).
 *
 * Pure types: no Dexie import, no IO. The storage engine is an implementation
 * detail of `src/lib/journal/`, and the domain must stay readable (and
 * testable) without it.
 *
 * INVARIANT (dossier §7) — the atomic local transaction must save *together*:
 *   1. the snapshot (the canonical candidate),
 *   2. the pending transaction (what still owes the server),
 *   3. the local sequence,
 *   4. the sync state.
 * All four are written inside ONE IndexedDB transaction. A partial write is
 * the failure mode this invariant exists to forbid: a snapshot without its
 * pending row would silently drop an author's change from the sync queue
 * while the UI kept claiming the text was safe.
 *
 * INVARIANT (constitution) — local durable state is not canonical server
 * state. `JournalSnapshot.revision` is the *base* revision the candidate was
 * derived from, never a revision the server has assigned to this content; the
 * server mints revisions on ACK (F1-4a) and nothing here may pretend otherwise.
 */

import type { CanonicalDocument, DocumentTransaction, VersionedDocument } from "../document/document";
import type { DocumentSchemaVersion } from "../document/document/schema";
import type { AwaitingReceipt } from "./drain";
import type { LocalSaveFailureReason, SyncState } from "./states";

/**
 * The newest canonical candidate for a document, as last written locally.
 * One row per document: the journal keeps the latest snapshot, while the
 * `pending` rows carry the history that still owes the server.
 */
export type JournalSnapshot<TDocument extends VersionedDocument = CanonicalDocument> = {
  documentId: string;
  /**
   * The canonical server revision this candidate was based on — NOT a
   * revision of `document` itself. Advances only when the server ACKs.
   */
  revision: number;
  document: TDocument;
  /** ISO-8601 instant of the local write. */
  savedAt: string;
};

/**
 * One queued transaction awaiting server CAS. Keyed by
 * `[documentId+localSeq]`, so the queue is ordered per document and an ACK
 * can clear a prefix of it (`clearPending`).
 *
 * These are debounced canonical candidates, never keystrokes: the constitution
 * forbids per-keystroke logging, and the editor only projects after the author
 * stops typing.
 */
export type PendingTransaction<T extends QueuedTransaction = DocumentTransaction> = {
  documentId: string;
  /** Monotonic, per document, starting at 1. Never reused, never decreases. */
  localSeq: number;
  tx: T;
  /** ISO-8601 instant the entry was queued. */
  queuedAt: string;
  /** R-143: the browser reported no network when this row was queued. */
  offline?: true;
};

/**
 * F-8 3d-2a (DAN-285): one evidence segment v2 and the document after its
 * last event, as the exact JCS bytes that were hashed and that go on the wire
 * (BACKEND 4.13 t. 2). A document's queue holds one kind of row only; these
 * rows are sent oldest first and never superseded (`planDrain`). The time of
 * each step is not here: it stays in the browser (`EvidenceTiming`).
 */
export type EvidenceSegmentTransaction = {
  kind: "EVIDENCE_SEGMENT";
  clientTransactionId: string;
  baseRevision: number;
  segment: Uint8Array;
  /** SHA-256 of `segment`; the receipt of this row must name it. */
  segmentHash: string;
  document: Uint8Array;
  sequenceFrom: number;
  sequenceTo: number;
  /** ISO-8601 instant the row was queued. */
  createdAt: string;
  /**
   * KR-V4-RESOLUTION (F4-EDI-R05-SRV): only on the row that keeps the text of
   * this device over a conflict; sent with it on every try, never on another.
   */
  resolution?: EvidenceResolution;
  /** OPORAVAK-SLANJA: the author kept this text and earlier steps were not received; the same mark on every try. */
  stepsNotReceived?: true;
  /** R-143: why, only beside that mark and only when it is known; the same on every try. */
  interruption?: NotReceivedCause;
};

/**
 * R-143: every step that was not received was recorded while the browser reported no network. The only cause this
 * device can show; without it the cause stays unknown.
 */
export type NotReceivedCause = "offline";

/** The text of this device kept over revision `conflictBaseRevision`, below the row's `baseRevision`. */
export type EvidenceResolution = { kind: "keep_local"; conflictBaseRevision: number };

export type QueuedTransaction = DocumentTransaction | EvidenceSegmentTransaction;

/**
 * What the journal takes from the recorder (`BuiltSegment` of
 * `src/editor/capture.ts` is assignable to it; the domain does not import the
 * editor). Only the bytes are trusted, and only after they are verified.
 */
export type EvidenceSegmentInput = {
  bytes: Uint8Array;
  sha256: string;
  document: Uint8Array;
  timing: {
    segmentHash: string;
    sequenceFrom: number;
    events: readonly { sequence: number; stepOffsetsMs: readonly number[] }[];
  };
  /** KR-V4-RESOLUTION: the segment keeps the text of this device over a conflict (checked against the row's base). */
  resolution?: EvidenceResolution;
  /** OPORAVAK-SLANJA: the segment holds only a text kept after steps that were not received (`KeptText`). */
  stepsNotReceived?: true;
  /** R-143: the cause of that mark (`KeptText`), never without it. */
  interruption?: NotReceivedCause;
  /** R-143: the browser reports no network now. */
  offline?: boolean;
  /** One isolated restore: the source revision whose label is owed after this segment's verified receipt. */
  restoreFromRevision?: number;
  /** R-205: that label names only this paragraph, put back from `restoreFromRevision`; never without it. */
  restoreBlockId?: string;
};

/**
 * A restore label owed for one exact segment, stored atomically with that segment in the existing
 * opaque owner scope. It contains no text. Only `recordAnswer` may fill the confirmed revision from
 * a verified receipt; the label's matching server answer permits deletion.
 */
export type RestoreIntent = {
  documentId: string;
  segmentHash: string;
  fromRevision: number;
  confirmedRevision: number | null;
  /** R-205: the one paragraph put back; absent for a whole version. */
  blockId?: string;
};

/** The time of every step of one segment: local only, kept until logout. */
export type EvidenceTiming = {
  segmentHash: string;
  documentId: string;
  sequenceFrom: number;
  events: { sequence: number; stepOffsetsMs: number[] }[];
};

/** The server's head of the chain: the last segment it acknowledged. */
export type EvidenceHead = { segmentHash: string | null; lastSequenceTo: number };

/** Why the recorder stopped; the text after it is not covered by evidence. */
export type EvidenceStop = "gap" | "unsupported_step" | "block_identity" | "too_large";

/**
 * F-8 3d-2b: the local text a document with evidence held when the author
 * took the server's version (`adoptServerEvidence`). Kept on the device
 * until the author lets it go; it blocks logout until then (owner decision
 * #476 c.6385940910).
 */
export type SalvageCopy<TDocument extends VersionedDocument = CanonicalDocument> = {
  id: number;
  documentId: string;
  document: TDocument;
  /** The state the author left, or the stop of the recorder once nothing was owed. */
  cause: "CONFLICT" | "RECOVERY_REQUIRED" | "EVIDENCE_STOPPED" | "REFUSED";
  /** Set when the text was saved after the recorder had stopped. */
  evidenceStopped?: EvidenceStop;
  localSeq: number;
  decidedAt: string;
  /** Set when the author kept the text of this device over the version taken (`KeptText`). */
  keep?: KeptText<TDocument>;
  /** Set when the author chose to keep this text; unlike `keep` it stays after `discardAfterSubmission`, so the copy never reads as a replaced text. */
  kept?: true;
  /**
   * OPORAVAK-SLANJA: a kept text this device has no receipt for, of a submitted work. `readSalvage` tells it with the
   * author's last words while the device holds them; `discardAfterSubmission` writes only the text that was chosen.
   */
  unreceived?: TDocument;
};

/**
 * ED-POB-16: the author's choice to keep the text of this device, written in the same transaction as the take, so it
 * outlives the page. It is owed until the journal's next write of the document: the text went into the work
 * (`saveSegment`) or the author decides again (`reopenConflict`).
 */
export type KeptText<TDocument extends VersionedDocument = CanonicalDocument> = {
  document: TDocument;
  /** The server's revision the author decided about; the text goes only over this one. */
  revision: number;
  /** The revision the text was written on, when it is known (KR-V4-RESOLUTION). */
  over?: number;
  /** OPORAVAK-SLANJA: steps behind this text were not received; the commit that carries it says so. */
  stepsNotReceived?: true;
  /** R-143: why, when the journal shows it. */
  interruption?: NotReceivedCause;
};

/** The work as the open route reported it (`OpenedWork` of 3c is assignable). */
export type EvidenceOpening = {
  documentId: string;
  currentRevision: number;
  documentHash: string;
  headSegmentHash: string | null;
  lastSequenceTo: number;
  document: Uint8Array;
  /** The evidence profile of the work's package; segments name it (BE-2). */
  evidenceProfileId: string;
};

/**
 * PIL-K-V3-BEZ-MREZE (owner decision 23. 11. 2026.): the open answer a
 * verified work opening was built from, kept beside the record (store
 * `works`, Dexie version 5) by `startEvidence` and `adoptServerEvidence`
 * whenever they are given one. `readVerifiedWork` verifies it again from these
 * bytes, so the work opens without a network; a record without this row (v1,
 * or made before version 5) opens as before. Never sent anywhere.
 */
export type StoredWorkOpening = {
  documentId: string;
  currentRevision: number;
  documentHash: string;
  headSegmentHash: string | null;
  lastSequenceTo: number;
  /** Exact JCS bytes of the opened snapshot, verified against `documentHash` at every read. */
  document: Uint8Array;
  evidenceProfileId: string;
  /** KR-V4-WEB: 4 only for a work verified as v4, with the v4 revision zero hash below; 5 likewise (ED-OGL-POPISI). */
  schemaVersion: DocumentSchemaVersion | 4 | 5;
  /** The revision zero hash the opening was verified with (the server's proof of a later v3 revision). */
  revisionZeroHash: string;
  /** ISO-8601 instant of the verified open. */
  verifiedAt: string;
};

/**
 * Per-document journal bookkeeping: the sync state as last known locally, the
 * high-water mark of the local sequence, and the last local failure reason.
 *
 * `state` is what the journal recorded; it is not a claim about the server.
 */
export type SyncMeta = {
  documentId: string;
  state: SyncState;
  /** Highest `localSeq` ever assigned for this document. */
  localSeq: number;
  /** Set when the last local write failed; cleared on the next success. */
  lastError?: LocalSaveFailureReason;
  /**
   * The row whose answer the queue is waiting on (`nextAwaitingReceipt`).
   * Written before the request leaves and kept by every local save, so a
   * reload replays exactly that row instead of a newer one on an old base.
   */
  awaitingReceipt?: AwaitingReceipt;
  /** Set on a document with evidence; moves only on a verified receipt. */
  evidenceHead?: EvidenceHead;
  /**
   * BE-2 (#476 c.6392622568): on a document with evidence, the profile the
   * open route named, so a segment can be built while the route is out of
   * reach. Written only from an open answer (`startEvidence`,
   * `adoptServerEvidence`) and kept by every other write; absent in a record
   * made before BE-2, which builds no segment until the route answers.
   */
  evidenceProfileId?: string;
  /** Set once the recorder stopped; cleared only by `adoptServerEvidence`. */
  evidenceStopped?: EvidenceStop;
  /**
   * On a document with evidence in CONFLICT: the highest revision a refusal
   * named. The server's version that is taken must reach it.
   */
  conflictRevision?: number;
  /** In a CONFLICT reopened over a kept text (`reopenConflict`): that text's mark, for the author's next choice. */
  stepsNotReceived?: true;
  /** R-143: and the cause of that mark. */
  interruption?: NotReceivedCause;
  /**
   * On a document with evidence in ERROR: the `localSeq` of the row the
   * server last refused for good, with no hold left. Any other answer clears it.
   */
  refusedLocalSeq?: number;
  /**
   * WEB-429-SYNC: the wait the server asked for (429 with Retry-After), kept
   * so that a reload or another tab sends nothing before `notBefore`
   * (`retry-after.ts`). Any other answer ends it. The queue is never touched.
   */
  serverWait?: ServerWait;
};

/**
 * WEB-429-SYNC: until when nothing of the document is sent, and how many
 * answers in a row asked for the wait. Written by `recordAnswer` with the
 * answer, read by the drain runner before every send.
 */
export type ServerWait = { notBefore: number; attempts: number };

/**
 * Everything the journal holds about one document, read back together. `T`
 * is the kind of row the reader's documents hold: the journal keeps one kind
 * per document, and a document with evidence (`evidenceHead`) only segments.
 */
export type JournalContents<T extends QueuedTransaction = DocumentTransaction, TDocument extends VersionedDocument = CanonicalDocument> = {
  snapshot: JournalSnapshot<TDocument> | null;
  /** Ascending by `localSeq`. */
  pending: PendingTransaction<T>[];
  meta: SyncMeta | null;
};
