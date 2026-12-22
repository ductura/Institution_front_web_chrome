import { sha256WebCrypto } from "@/domain/forensics/crypto";
import { canonicalizeJcs } from "@/domain/forensics/jcs";
import type { EvidenceSegmentV2 } from "@/domain/forensics/evidence-segment-v2";
import { browserTransport } from "../api";
import { fetchReplayRecord, replayStepsFor, type ReplayOutcome, type ShowBeginning } from "../replay";
import type { SubmissionReceipt } from "../submission";
import { readTeacherWorkReceipt } from "../teacher-work";
import { buildReplayPlayer } from "./replay-player";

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
 * Only the currently confirmed submission has a receipt route. The server binds the signed
 * receipt to the stored submission. Check its digest and match the exact bytes already open,
 * then require that head on every reading. Never seek by revision number or show a live fallback.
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
  showBeginning?: ShowBeginning,
): Promise<ReplayOutcome> {
  try {
    if (!current()) return ended;
    const work = await readTeacherWorkReceipt(documentId, current, { fetchImpl });
    if (!current()) return ended;
    if (work.kind !== "ready") return { kind: work.kind };
    if ((work.state !== "predano" && work.state !== "nakon_roka") || work.submission.kind !== "potvrdeno") return unavailable;
    const receipt = work.submission.receipt;
    if (receipt.payload.assignmentId !== work.assignmentId) return unavailable;
    if (opened && (work.assignmentId !== opened.assignmentId || work.studentId !== opened.studentId ||
        await sha256WebCrypto(opened.document) !== receipt.payload.artifactSha256)) return unavailable;
    return loadReceiptReplay(documentId, revision, receipt, current, fetchImpl, showBeginning);
  } catch {
    return unavailable;
  }
}

/** The role-specific read has already confirmed the receipt's assignment. Only the exact
 * head and final canonical document named by that receipt may be played. */
export async function loadReceiptReplay(
  documentId: string, revision: number, receipt: SubmissionReceipt, current: () => boolean,
  fetchImpl: typeof browserTransport = browserTransport, showBeginning?: ShowBeginning,
): Promise<ReplayOutcome> {
  try {
    if (!current()) return ended;
    const { payload, payloadDigestSha256 } = receipt;
    if (payload.documentId !== documentId || payload.revision !== revision ||
        await sha256WebCrypto(canonicalizeJcs(payload)) !== payloadDigestSha256) return unavailable;
    if (!current()) return ended;
    const read = await fetchReplayRecord(documentId, current, fetchImpl, payload.evidenceHeadSegmentHash, showBeginning);
    if (!current()) return ended;
    if (read.kind !== "ok") return read;
    const { record, sessions } = read;
    const steps = replayStepsFor(record);
    if (steps === null || record.head?.segmentHash !== payload.evidenceHeadSegmentHash) return unavailable;
    const player = await buildReplayPlayer(record, steps);
    if (!current()) return ended;
    if (!player.ok || player.end !== "complete") return unavailable;
    // The verified segment hashes refer to canonical documents. player.documentAt is editor JSON.
    const last = record.segments.at(-1);
    if (last === undefined) return unavailable;
    const final = JSON.parse(last) as EvidenceSegmentV2;
    if (final.documentId !== documentId || final.finalDocumentHash !== payload.artifactSha256) return unavailable;
    return { kind: "ok", player, sessions };
  } catch {
    return unavailable;
  }
}
