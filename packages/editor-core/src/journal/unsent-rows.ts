/**
 * IP-5: what several writers' work keeps on this device beside its single writer record (tables of version 7). `unsentWorks`
 * is small and read by every write; the confirmed document and the frozen shipment stand apart, so a key never reads them.
 *
 * An app from before version 7 knows none of these tables. While they hold anything the server lacks, or a returned text
 * nobody has taken, the old record is COVERED: it carries `evidenceStopped`, which that app can neither send past nor sign
 * out over, and the sheet's text. `cover.localSeq` names the record this app left; any other number means the old app wrote.
 */
import type { Transaction } from "dexie";

import { newNodeId, paragraphNode, textNode, type VersionedDocument } from "../document/document";
import { wordsOfStored, type StoredChange } from "../editor/stored-words";
import type { ReturnedText, Shipment } from "../editor/unsent-changes";
import type { EvidenceHead, SalvageCopy, SyncMeta } from "../sync/journal-types";

export const UNSENT_STORES = {
  unsentWorks: "documentId", unsentBases: "documentId", unsentShipments: "documentId", unsentChanges: "[documentId+index],documentId",
} as const;
const UNSENT_TABLES = ["unsentWorks", "unsentBases", "unsentShipments", "unsentChanges"] as const;
/** Every table a write of this record touches. */
export const UNSENT_SCOPE = [...UNSENT_TABLES, "snapshots", "pending", "meta", "control", "salvage"] as const;

export type UnsentBase = { readonly revision: number; readonly head: EvidenceHead; readonly document: Uint8Array; readonly sha256: string };

export type UnsentWork = {
  documentId: string;
  schemaVersion: 4 | 5;
  /** Grows with every write: a tab that did not make the last one cannot write. */
  stamp: number;
  revision: number;
  head: EvidenceHead;
  /** Hash of the document in `unsentBases`. */
  sha256: string;
  count: number;
  part: number;
  refused: string | null;
  stale: boolean;
  cover: { localSeq: number } | null;
};
export type UnsentChangeRow = { documentId: string; index: number; change: StoredChange };

export type UnsentWrite = {
  readonly stamp: number;
  /** Rows from this one on are replaced by `changes`; those before it stay as they are. */
  readonly from: number;
  readonly changes: readonly StoredChange[];
  readonly shipment: Shipment | null;
  readonly part: number;
  readonly refused: string | null;
  readonly stale: boolean;
  /** Text that left the sheet since the last write. */
  readonly returned: readonly ReturnedText[];
  /** Given when the confirmed document moved. */
  readonly base?: UnsentBase;
  /** The sheet as it now stands, for the old record; needed for the first thing unsent. */
  readonly text?: VersionedDocument;
};

/**
 * What became of the old record since this app last wrote. `same`: nothing. `wrote`: the old app went on writing without
 * evidence; that text is now a copy. `adopted`: it took the server's version. `discarded`: it threw the work's record away
 * after its submission. `damaged`: the rows do not make a whole. After the last three nothing goes out by itself.
 */
export type UnsentSince = "same" | "wrote" | "adopted" | "discarded" | "damaged";

export type UnsentOpened = {
  readonly work: UnsentWork;
  readonly base: Uint8Array | null;
  readonly changes: readonly StoredChange[];
  readonly shipment: Shipment | null;
  readonly since: UnsentSince;
};

export type ReturnedCopy = SalvageCopy<VersionedDocument> & { returned: readonly ReturnedText[] };

const seq = (raw: unknown): raw is number => typeof raw === "number" && Number.isSafeInteger(raw) && raw >= 0;

export function isUnsentWork(raw: unknown): raw is UnsentWork {
  const row = raw as UnsentWork | null | undefined;
  return typeof row === "object" && row !== null && typeof row.documentId === "string" && (row.schemaVersion === 4 || row.schemaVersion === 5) && seq(row.stamp) && seq(row.revision) && seq(row.count) &&
    seq(row.part) && typeof row.sha256 === "string" && seq(row.head?.lastSequenceTo) && typeof row.stale === "boolean" &&
    (row.refused === null || typeof row.refused === "string") && (row.cover === null || seq(row.cover?.localSeq));
}

export function isChangeRow(raw: unknown): raw is UnsentChangeRow {
  const row = raw as UnsentChangeRow | null | undefined;
  return typeof row === "object" && row !== null && seq(row.index) && typeof row.change === "object" && row.change !== null &&
    Array.isArray(row.change.steps) && typeof row.change.origin?.source === "string" && seq(row.change.origin.at) && seq(row.change.part);
}

/** A place in the order nothing can be read from: what comes after it is not put back, only its words are. */
const LOST: StoredChange = { origin: { source: "unattributed", at: 0, alone: true }, part: 0, whole: null, steps: [{ kind: "step", json: null }] };

/** The changes in their order; a missing, doubled or unreadable row leaves its place empty. */
export function changesOf(work: UnsentWork, rows: readonly unknown[]): { changes: StoredChange[]; whole: boolean } {
  const read = new Map<number, StoredChange>();
  for (const row of rows) if (isChangeRow(row)) read.set(row.index, row.change);
  const length = Math.max(work.count, rows.length, ...[...read.keys()].map((index) => index + 1));
  const changes = Array.from({ length }, (_, index) => read.get(index) ?? LOST);
  return { changes, whole: read.size === length && length === work.count };
}

/**
 * How many works hold anything unsent. Null: a row cannot be read, so nobody can say; never taken for nothing.
 */
export function unsentWorksHeld(works: readonly unknown[], rows: readonly unknown[], shipments: number): number | null {
  if (!works.every(isUnsentWork) || !rows.every(isChangeRow)) return null;
  const held = new Set(rows.map((row) => row.documentId));
  for (const work of works) if (work.count > 0) held.add(work.documentId);
  return Math.max(held.size, shipments);
}

const table = <T>(tx: Transaction, name: string) => tx.table<T>(name);

export async function readUnsentRows(tx: Transaction, documentId: string) {
  const [work, base, shipment, rows] = await Promise.all([
    table<unknown>(tx, "unsentWorks").get(documentId), table<{ document?: unknown }>(tx, "unsentBases").get(documentId),
    table<{ shipment?: Shipment }>(tx, "unsentShipments").get(documentId),
    table<unknown>(tx, "unsentChanges").where("documentId").equals(documentId).toArray(),
  ]);
  return { work, base: base?.document instanceof Uint8Array ? base.document : null, shipment: shipment?.shipment ?? null, rows };
}

export async function deleteUnsentRows(tx: Transaction, documentId: string): Promise<void> {
  await Promise.all([
    ...UNSENT_TABLES.slice(0, 3).map((name) => table(tx, name).delete(documentId)),
    table(tx, "unsentChanges").where("documentId").equals(documentId).delete(),
  ]);
}

export const returnedCopies = async (tx: Transaction, documentId: string): Promise<ReturnedCopy[]> =>
  (await table<ReturnedCopy>(tx, "salvage").where("documentId").equals(documentId).toArray()).filter((copy) => Array.isArray(copy.returned));

/** The same words as a document any app of these versions opens: a paragraph for each line. */
const documentOf = (schemaVersion: 4 | 5, returned: readonly ReturnedText[]): VersionedDocument => ({
  schemaVersion, sources: [],
  nodes: returned.flatMap(({ text }) => text.split("\n")).map((line) => paragraphNode(newNodeId(), line === "" ? [] : [textNode(line)])),
} as unknown as VersionedDocument);

/** Returned text is kept as a copy of the kind the old app already shows, holds a sign-out for and lets the author release. */
export async function keepReturned(
  tx: Transaction, documentId: string, returned: readonly ReturnedText[], schemaVersion: 4 | 5, localSeq: number, at: string,
): Promise<void> {
  if (returned.length === 0) return;
  const document = documentOf(schemaVersion, returned);
  await table<Omit<ReturnedCopy, "id">>(tx, "salvage").add({
    documentId, document, cause: "EVIDENCE_STOPPED", evidenceStopped: "gap", localSeq, decidedAt: at, returned,
  });
}

export const wordsOf = (changes: readonly StoredChange[]): ReturnedText[] =>
  changes.map((change) => ({ text: wordsOfStored(change), origin: change.origin, pos: null })).filter(({ text }) => text.trim() !== "");

/** Replaces the rows, the base and the shipment as `write` says, and gives the new row; the old record is not touched here. */
export async function putUnsentRows(tx: Transaction, work: UnsentWork, write: UnsentWrite): Promise<UnsentWork> {
  const { documentId } = work;
  const changes = table<UnsentChangeRow>(tx, "unsentChanges");
  if (write.from < work.count) await changes.where("[documentId+index]").between([documentId, write.from], [documentId, Infinity]).delete();
  await changes.bulkPut(write.changes.map((change, i) => ({ documentId, index: write.from + i, change })));
  const shipments = table<{ documentId: string; shipment: Shipment }>(tx, "unsentShipments");
  if (write.shipment) await shipments.put({ documentId, shipment: write.shipment });
  else await shipments.delete(documentId);
  if (write.base) await table(tx, "unsentBases").put({ documentId, document: write.base.document });
  const { revision, head, sha256 } = write.base ?? work;
  return { ...work, stamp: work.stamp + 1, revision, head, sha256, count: write.from + write.changes.length, part: write.part, refused: write.refused, stale: write.stale };
}

/** The old record while anything is unsent, and once nothing is. */
/** The stop an older app reads while something here is unsent. A record that stopped for another cause keeps that cause. */
const COVER = "gap";
export const coveredMeta = (meta: SyncMeta, head: EvidenceHead): SyncMeta => {
  const { lastError: _error, ...rest } = meta;
  return { ...rest, localSeq: meta.localSeq + 1, state: "LOCAL_DURABLE", evidenceHead: head, evidenceStopped: meta.evidenceStopped ?? COVER };
};
export const settledMeta = (meta: SyncMeta, head: EvidenceHead): SyncMeta => {
  const { lastError: _error, evidenceStopped, ...rest } = meta;
  const stopped = evidenceStopped !== undefined && evidenceStopped !== COVER;
  return { ...rest, localSeq: meta.localSeq + 1, state: stopped ? "LOCAL_DURABLE" : "SYNCED", evidenceHead: head, ...(stopped && { evidenceStopped }) };
};
