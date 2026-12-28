// NF-NAS-4: "Zapisnik događaja", the events of one work and the state of their chain, decided here and only here.
// The chain is recomputed with verifyEvidenceChainV2 (the one check the replay uses); the signed receipt with
// verifyReceipt (the student's own check of the receipt). "verified" needs both: the chain holds AND the receipt
// signature holds AND the receipt signs exactly this head. Events have no time of their own (D-24, D-56): a row
// shows the whole minutes its segment carries, as the student's device wrote them. Nothing here sums, rates or
// compares events, and nothing is said about the student.
import type { RestoreMark } from "../../../../../../../src/client/replay-marks";
import { isBlankLine } from "../../../../../../../src/client/replay-record/blank-line";
import { DEFAULT_STAMP, type Stamp } from "../../../settings/region/region";
import { sha256WebCrypto } from "../../../../../../editor-core/src/document/forensics/crypto";
import { verifyEvidenceChainV2, type EvidenceChainHeadV2, type EvidenceChainVerificationV2 } from "../../../../../../editor-core/src/document/forensics/evidence-chain-v2";
import type { EvidenceStepFormat } from "../../../../../../editor-core/src/document/forensics/evidence-segment-v2";
import { ed25519Supported, verifyReceipt, type Bytes } from "../../../student/evidence/log-crypto";
import { eventLogMessages as t } from "./messages.hr";

export type PublicKey = { readonly algorithm: string; readonly keyId: string; readonly keyVersion: string; readonly spki: Bytes };

/** The signed receipt as read: none yet (not submitted, or not bound), not readable, or the envelope with the server's keys (null: not readable). */
export type ReceiptRead =
  /** "withheld": the receipt exists and opens when the assignment shows its students' names. */
  | { readonly kind: "none" | "unavailable" | "withheld" }
  | { readonly kind: "signed"; readonly envelope: unknown; readonly keys: readonly PublicKey[] | null };

export type EventLogRead =
  | { readonly kind: "ready"; readonly segments: readonly string[]; readonly head: EvidenceChainHeadV2 | null; readonly receipt: ReceiptRead;
      /** The restores the server names, by the hash of the segment each one ends. */
      readonly restores?: Readonly<Record<string, RestoreMark>> }
  /** "withheld": the record opens when the assignment shows its students' names. */
  | { readonly kind: "signedOut" | "unavailable" | "withheld" };

export type ChainState =
  | { readonly kind: "intact" | "otherDocument" | "head" | "unavailable" }
  /** 1-based: the first event of the segment that breaks the chain, and that segment. */
  | { readonly kind: "broken"; readonly event: number; readonly segment: number };

export type SignatureState =
  | { readonly kind: "verified" | "none" | "unavailable" | "withheld" | "failed" }
  /** The receipt signs another head; `segment` when that head is a segment of this record. */
  | { readonly kind: "otherHead"; readonly segment: number | null };

export type Note =
  | { readonly kind: "gap"; readonly from: number; readonly to: number }
  | { readonly kind: "regression"; readonly from: number }
  | { readonly kind: "documentBreak"; readonly event: number };

export type EventRow = { readonly id: string; readonly sequence: number; readonly time: string; readonly kind: string; readonly steps: number };

/** `signature` is null when the chain does not hold: a signature over a head that is not this one says nothing here. */
export type EventLog = { readonly chain: ChainState; readonly signature: SignatureState | null; readonly notes: readonly Note[]; readonly rows: readonly EventRow[] };

export type EventLogState = { readonly kind: "loading" | "signedOut" | "unavailable" | "withheld" } | { readonly kind: "ready"; readonly log: EventLog };

/** The step formats a segment may name (evidence-segment-v2.ts); a record of any other is not read here. */
const FORMATS = [
  "ductus-edit-steps-v1", "ductus-edit-steps-v2", "ductus-edit-steps-v3", "ductus-edit-steps-v4", "ductus-edit-steps-v5", "ductus-slide-steps-v1", "ductus-sheet-steps-v1",
] as const satisfies readonly EvidenceStepFormat[];

type Segment = {
  documentId?: unknown; sequenceFrom?: unknown; sequenceTo?: unknown; observedStartedAt?: unknown; observedEndedAt?: unknown;
  events?: unknown; captureContext?: { transactionFormat?: unknown };
};
type Event = { sequence?: unknown; source?: unknown; steps?: unknown; pasteOrigin?: { kind?: unknown }; pasteExternal?: unknown };

function parse(text: string): Segment | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Segment) : null;
  } catch {
    return null;
  }
}

const num = (value: unknown): number | null => (Number.isSafeInteger(value) ? (value as number) : null);
const label = (key: unknown, table: Readonly<Record<string, string>>): string | null =>
  typeof key === "string" && Object.hasOwn(table, key) ? table[key]! : null;

/** For each segment the version its last event brought back, or null. */
async function restoredOf(texts: readonly string[], restores: Readonly<Record<string, RestoreMark>> = {}): Promise<(number | null)[]> {
  if (Object.keys(restores).length === 0) return [];
  const hashes = await Promise.all(texts.map((text) => sha256WebCrypto(text)));
  return hashes.map((hash) => (Object.hasOwn(restores, hash) ? restores[hash]!.restoredFromRevision : null));
}

/**
 * One row per event of `segments`, oldest first, in the order the record holds them. `restored[i]` is the version the
 * last event of segment i brought back; an event of any source but `unattributed` is not a restore (the server's
 * restoreShaped), and its row says what the event is.
 */
export function rowsOf(segments: readonly (Segment | null)[], stamp: Stamp = DEFAULT_STAMP, restored: readonly (number | null)[] = []): EventRow[] {
  return segments.flatMap((segment, index) => {
    if (segment === null || !Array.isArray(segment.events)) return [];
    const from = typeof segment.observedStartedAt === "string" ? stamp.dateTime(segment.observedStartedAt) : "";
    const to = typeof segment.observedEndedAt === "string" ? stamp.dateTime(segment.observedEndedAt) : from;
    return (segment.events as Event[]).map((event, at, events) => {
      const version = at === events.length - 1 && event.source === "unattributed" ? restored[index] ?? null : null;
      // PASTE-IZVOR: a `ductura-document` claim has no label, so it reads as unobserved until the server can confirm it.
      const origin = event.source === "paste"
        ? label(event.pasteOrigin?.kind, t.pasteOrigin) ?? label(event.pasteExternal, t.pasteExternal)
        : event.source === "unattributed" && isBlankLine(event.steps) ? t.blankLine : null;
      return {
        id: `${index}-${at}`, sequence: num(event.sequence) ?? 0, time: t.range(from, to),
        kind: version !== null ? t.restored(version) : origin ?? label(event.source, t.sources) ?? t.sources.other, steps: Array.isArray(event.steps) ? event.steps.length : 0,
      };
    });
  });
}

function notesOf(chain: Extract<EvidenceChainVerificationV2, { ok: true }>): Note[] {
  return chain.discontinuities.flatMap((d): Note[] => [
    ...(d.sequence === "gap" ? [{ kind: "gap", from: d.previousSequenceTo + 1, to: d.sequenceFrom - 1 } as const] : []),
    ...(d.sequence === "regression" ? [{ kind: "regression", from: d.sequenceFrom } as const] : []),
    ...(d.documentHashBreak ? [{ kind: "documentBreak", event: d.sequenceFrom } as const] : []),
  ]);
}

async function signatureOf(
  receipt: ReceiptRead, documentId: string, head: EvidenceChainHeadV2 | null, segments: readonly string[], supported: () => Promise<boolean>,
): Promise<SignatureState> {
  if (receipt.kind !== "signed") return { kind: receipt.kind };
  if (receipt.keys === null || !(await supported())) return { kind: "unavailable" };
  const check = await verifyReceipt(receipt.envelope, receipt.keys);
  if (!check.ok) return { kind: "failed" };
  const payload = (receipt.envelope as { payload: { documentId?: unknown; evidenceHeadSegmentHash?: unknown } }).payload;
  if (payload.documentId === documentId && head !== null && payload.evidenceHeadSegmentHash === head.segmentHash) return { kind: "verified" };
  if (payload.documentId !== documentId) return { kind: "otherHead", segment: null };
  const hashes = await Promise.all(segments.map((text) => sha256WebCrypto(text)));
  const at = hashes.indexOf(String(payload.evidenceHeadSegmentHash));
  return { kind: "otherHead", segment: at < 0 ? null : at + 1 };
}

/** The chain, the signature, the gaps and the rows of one read record. Never throws. */
export async function checkEventLog(
  documentId: string, read: Extract<EventLogRead, { kind: "ready" }>, supported: () => Promise<boolean> = ed25519Supported, stamp: Stamp = DEFAULT_STAMP,
): Promise<EventLog> {
  const none = (chain: ChainState): EventLog => ({ chain, signature: null, notes: [], rows: [] });
  const parsed = read.segments.map(parse);
  const first = parsed[0];
  let format: EvidenceStepFormat | undefined;
  if (first) {
    const named = first.captureContext?.transactionFormat;
    if (typeof named === "string" && !(FORMATS as readonly string[]).includes(named)) return none({ kind: "unavailable" });
    if (typeof named === "string") format = named as EvidenceStepFormat;
    if (first.documentId !== documentId) return none({ kind: "otherDocument" });
  }
  let chain: EvidenceChainVerificationV2;
  try {
    chain = await verifyEvidenceChainV2(read.segments, read.head, format);
  } catch {
    return none({ kind: "unavailable" });
  }
  const restored = await restoredOf(read.segments, read.restores).catch(() => []);
  if (!chain.ok) {
    if (chain.index === null) return { chain: { kind: "head" }, signature: null, notes: [], rows: rowsOf(parsed, stamp, restored) };
    const at = chain.index;
    const event = num(parsed[at]?.sequenceFrom) ?? (num(parsed[at - 1]?.sequenceTo) ?? 0) + 1;
    return { chain: { kind: "broken", event, segment: at + 1 }, signature: null, notes: [], rows: rowsOf(parsed.slice(0, at), stamp, restored) };
  }
  try {
    const signature = await signatureOf(read.receipt, documentId, chain.head, read.segments, supported);
    return { chain: { kind: "intact" }, signature, notes: notesOf(chain), rows: rowsOf(parsed, stamp, restored) };
  } catch {
    return { chain: { kind: "intact" }, signature: { kind: "unavailable" }, notes: notesOf(chain), rows: rowsOf(parsed, stamp, restored) };
  }
}

/** Rows shown at once; "Prikaži starije" adds as many again. */
export const PAGE_SIZE = 50;

/** The newest `pages` pages of rows, oldest first; never fewer than one page, never more than there are. */
export function visibleRows(rows: readonly EventRow[], pages: number): readonly EventRow[] {
  return rows.slice(Math.max(0, rows.length - Math.max(1, Math.floor(pages)) * PAGE_SIZE));
}
