/**
 * IP-5: what the drain runner sees of a work several people write. The frozen shipment is its one owed row, so the retries,
 * the server's wait, the receipt's signature and the reading of every answer are the runner's own and stand in one place.
 */
import type { UnsentChanges, Shipment } from "../../editor/unsent-changes";
import { ackedRevision, nextAwaitingReceipt, type DrainOutcome, type QueuedRow } from "../drain";
import type { EvidenceSegmentTransaction, JournalContents, QueuedTransaction, SyncMeta } from "../journal-types";
import type { SyncState } from "../states";
import type { DrainJournal } from "./drain-runner";

/** Answers in which the server read the shipment and refused it for good, as in the journal of a single writer. */
const FINAL: ReadonlySet<unknown> = new Set(["too_large", "not_found", "invalid_document", "invalid_client_transaction_id", "txid_reused"]);

export class UnsentDrain implements DrainJournal {
  private row: (QueuedRow & { tx: EvidenceSegmentTransaction }) | null = null;
  private meta: SyncMeta;

  constructor(
    private readonly documentId: string,
    private readonly changes: UnsentChanges,
    /** Resolves once the sheet at this moment is in the journal, `text`: with its text for an older app; throws when it is not. */
    private readonly keep: (text?: boolean) => Promise<void>,
    private readonly now: () => Date,
  ) {
    this.meta = { documentId, state: "LOCAL_DURABLE", localSeq: 0 };
  }

  get state(): SyncState {
    return this.meta.state;
  }

  /** The author wrote on, and it is kept: the last failure no longer describes what the device holds. */
  saved(): void {
    if (this.meta.state === "ERROR" || this.meta.state === "SYNCED") this.meta = { ...this.meta, state: "LOCAL_DURABLE" };
  }

  /** The shipment the next step sends. The same one keeps its place, its hold and the server's wait. */
  offer(shipment: Shipment): void {
    if (this.row?.tx.clientTransactionId === shipment.clientTransactionId) return;
    const { localSeq, serverWait } = this.meta;
    const { clientTransactionId, baseRevision, segment, segmentHash, document, sequenceTo } = shipment;
    this.meta = { documentId: this.documentId, state: "LOCAL_DURABLE", localSeq: localSeq + 1, ...(serverWait ? { serverWait } : {}) };
    const at = this.now().toISOString();
    this.row = {
      documentId: this.documentId, localSeq: this.meta.localSeq, queuedAt: at,
      tx: { kind: "EVIDENCE_SEGMENT", clientTransactionId, baseRevision, segment, segmentHash, document, sequenceFrom: this.changes.base.head.sequenceFrom, sequenceTo, createdAt: at },
    };
  }

  async read(): Promise<JournalContents<QueuedTransaction>> {
    return { snapshot: null, pending: this.row ? [this.row] : [], meta: this.meta };
  }

  /** The shipment is kept before it leaves: without that, no request (plan IP-5, 2). */
  async beginSend(): Promise<SyncMeta> {
    await this.keep(true);
    return (this.meta = { ...this.meta, state: "SYNCING" });
  }

  async recordAnswer(_documentId: string, sent: QueuedRow, outcome: DrainOutcome, state: SyncState | null) {
    const key = sent.tx.clientTransactionId;
    const awaitingReceipt = nextAwaitingReceipt(sent, outcome, this.meta.awaitingReceipt ?? null);
    const acked = awaitingReceipt === null ? ackedRevision(outcome) : null;
    const { awaitingReceipt: _held, serverWait: _wait, ...rest } = this.meta;
    const wait = outcome.status === "rate_limited" ? outcome.wait : undefined;
    this.meta = { ...rest, state: state ?? rest.state, ...(awaitingReceipt ? { awaitingReceipt } : {}), ...(wait ? { serverWait: wait } : {}) };
    if (acked !== null) this.changes.answered(key, { status: "accepted", revision: acked });
    else if (outcome.status === "stale_base" || FINAL.has(outcome.status)) this.changes.answered(key, { status: outcome.status });
    if (acked !== null) this.row = null;
    // Kept or not, the answer holds: the next write brings all of it, and a closed tab sends the same bytes under the same key.
    await this.keep().catch(() => undefined);
    return { meta: this.meta, pending: this.row ? [this.row] : [], ackedRevision: acked };
  }
}
