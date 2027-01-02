import { checkedInsertions, sameSubmission, type InsertionRequest } from "./checked-insertions";
import { sha256WebCrypto } from "@/domain/forensics/crypto";
import { canonicalizeJcs } from "@/domain/forensics/jcs";
import type { EvidenceSegmentV2 } from "@/domain/forensics/evidence-segment-v2";
import { browserTransport } from "../api";
import { fetchReplayRecord, refusalOf, withParagraphRestores, type ReplayOutcome, type ShowBeginning } from "../replay";
import type { SubmissionReceipt } from "../submission";
import { readTeacherWorkReceipt } from "../teacher-work";
import { readEarlierReceipt, type HistoryScope } from "./earlier-receipt";
import { runReplay } from "./replay-run";
import type { ReplayProgress } from "./replay-timeline";

type Player = Extract<ReplayOutcome, { kind: "ok" }>["player"];
type ReceiptFacts = Readonly<{ revision: number; segments: number; artifact: string; head: string }>;

// Keep only the matching receipt cut, never a document-level summary, identity or signature.
const receiptFacts = new WeakMap<Player, ReceiptFacts>();
export function receiptFactsFor(player: Player, revision: number): ReceiptFacts | null {
  const facts = receiptFacts.get(player);
  return facts?.revision === revision && player.end === "complete" ? facts : null;
}

// Keep the role-specific route and a digest of its scope. A different caption
// cannot change the route or select a different student's submission.
type Lookup = Readonly<{
  role: HistoryScope["role"]; documentId: string; assignmentId: string;
  scopeDigest: string; receiptDigest: string;
}>;
const lookups = new WeakMap<Player, Lookup>();
export function receiptLookupFor(player: Player, revision: number, role: HistoryScope["role"]): Lookup | null {
  const lookup = lookups.get(player);
  return lookup?.role === role && receiptFactsFor(player, revision) ? lookup : null;
}

export type SubmittedReplayTarget = {
  assignmentId: string;
  studentId: string;
  documentId: string;
  revision: number;
  document: string;
};

const unavailable = { kind: "unavailable" } as const;
const ended = { kind: "signedOut" } as const;

/**
 * The server binds the signed receipt to the stored submission: the current one on the work's
 * own route, an earlier one in the submission history. Check its digest and match the exact
 * bytes already open, then require that head on every reading. Never seek by revision number
 * or show a live fallback.
 */
export async function loadSubmittedReplay(
  target: SubmittedReplayTarget,
  current: () => boolean,
  fetchImpl: typeof browserTransport = browserTransport,
): Promise<ReplayOutcome> {
  return loadTeacherReceiptReplay(target.documentId, target.revision, current, fetchImpl, target);
}

/** For dedicated submitted links, re-read the receipt under the teacher's current access.
 * The list panel additionally checks the opened document bytes and student identity. */
export async function loadTeacherReceiptReplay(
  documentId: string, revision: number, current: () => boolean,
  fetchImpl: typeof browserTransport = browserTransport, opened?: SubmittedReplayTarget,
  showBeginning?: ShowBeginning, progress?: ReplayProgress, insertions?: InsertionRequest,
): Promise<ReplayOutcome> {
  try {
    if (!current()) return ended;
    const work = await readTeacherWorkReceipt(documentId, current, { fetchImpl });
    if (!current()) return ended;
    if (work.kind !== "ready") return work.kind === "unavailable" ? { kind: "unavailable", cause: "later" } : { kind: work.kind };
    if ((work.state !== "predano" && work.state !== "nakon_roka") || work.submission.kind !== "potvrdeno") return unavailable;
    const receipt = work.submission.receipt;
    if (receipt.payload.assignmentId !== work.assignmentId) return unavailable;
    if (opened && (work.assignmentId !== opened.assignmentId || work.studentId !== opened.studentId)) return unavailable;
    return await loadSubmittedVersion(documentId, revision, receipt,
      { role: "teacher", assignmentId: work.assignmentId, studentId: work.studentId },
      current, fetchImpl, showBeginning, opened?.document, progress, insertions);
  } catch {
    return unavailable;
  }
}

/**
 * The submitted version `revision`, given the receipt of the current one, whose assignment the
 * role-specific read has already confirmed. The current version must still be the whole record.
 * An earlier one has its own receipt and is the record up to that receipt's head (ARH-R1).
 */
export async function loadSubmittedVersion(
  documentId: string, revision: number, receipt: SubmissionReceipt, scope: HistoryScope, current: () => boolean,
  fetchImpl: typeof browserTransport = browserTransport, showBeginning?: ShowBeginning, openedDocument?: string, progress?: ReplayProgress, insertions?: InsertionRequest,
): Promise<ReplayOutcome> {
  try {
    if (!current()) return ended;
    if (receipt.payload.documentId !== documentId || revision > receipt.payload.revision) return unavailable;
    const earlier = revision < receipt.payload.revision;
    // The discussion concerns the active submission only. A stale pin must
    // not trigger a history read even if the earlier edition remains playable.
    if (insertions && (earlier || !sameSubmission(insertions.receipt, receipt))) return unavailable;
    let chosen = receipt;
    if (earlier) {
      const read = await readEarlierReceipt(documentId, revision, scope, { fetchImpl });
      if (!current()) return ended;
      if (read.kind !== "ready") return { kind: read.kind };
      chosen = read.receipt;
    }
    if (openedDocument !== undefined && await sha256WebCrypto(openedDocument) !== chosen.payload.artifactSha256) return unavailable;
    const outcome = await loadReceiptReplay(documentId, revision, chosen, current, fetchImpl, showBeginning, earlier, progress, insertions);
    if (!insertions && outcome.kind === "ok" && receiptFactsFor(outcome.player, revision)) {
      const scopeDigest = await sha256WebCrypto(canonicalizeJcs(scope));
      if (!current()) return ended;
      lookups.set(outcome.player, Object.freeze({
        role: scope.role, documentId, assignmentId: scope.assignmentId, scopeDigest, receiptDigest: chosen.payloadDigestSha256,
      }));
    }
    return outcome;
  } catch {
    return unavailable;
  }
}

/** Only the exact head and final canonical document named by the receipt may be played.
 * `earlier` says that the record may go on after that head; what follows it is left out. */
async function loadReceiptReplay(
  documentId: string, revision: number, receipt: SubmissionReceipt, current: () => boolean,
  fetchImpl: typeof browserTransport, showBeginning: ShowBeginning | undefined, earlier: boolean, progress: ReplayProgress | undefined, insertions?: InsertionRequest,
): Promise<ReplayOutcome> {
  try {
    if (!current()) return ended;
    const { payload, payloadDigestSha256 } = receipt;
    if (payload.documentId !== documentId || payload.revision !== revision ||
        await sha256WebCrypto(canonicalizeJcs(payload)) !== payloadDigestSha256) return unavailable;
    if (!current()) return ended;
    const head = payload.evidenceHeadSegmentHash;
    const read = await fetchReplayRecord(documentId, current, fetchImpl, earlier ? undefined : head, showBeginning, earlier ? head : undefined);
    if (!current()) return ended;
    if (read.kind !== "ok") return read;
    const { record, sessions } = read;
    if (record.head?.segmentHash !== head) return unavailable;
    const player = await runReplay(await withParagraphRestores(documentId, record, current, fetchImpl), progress);
    if (!current()) return ended;
    if (!player.ok) return refusalOf(player, record);
    if (player.end !== "complete") return unavailable;
    // The verified segment hashes refer to canonical documents. player.documentAt is editor JSON.
    const last = record.segments.at(-1);
    if (last === undefined) return unavailable;
    const final = JSON.parse(last) as EvidenceSegmentV2;
    if (final.documentId !== documentId) return unavailable;
    // The record is whole, but it does not end at the submitted text.
    if (final.finalDocumentHash !== payload.artifactSha256) return { kind: "damaged", part: record.segments.length, parts: record.segments.length };
    // Only the current receipt is eligible. Keep the raw record inside its
    // existing verification scope and hand out only the bounded projection.
    if (!earlier && insertions) {
      const items = checkedInsertions(insertions.receipt, { receipt, record, player });
      if (!current()) return ended;
      insertions.accept(items);
    }
    // A consumer can synchronously close its view while taking the projection.
    if (!current()) return ended;
    if (!insertions) receiptFacts.set(player, Object.freeze({ revision, segments: record.segments.length, artifact: final.finalDocumentHash, head }));
    return { kind: "ok", player, sessions };
  } catch {
    return unavailable;
  }
}
