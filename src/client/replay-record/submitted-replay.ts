import { sha256WebCrypto } from "@/domain/forensics/crypto";
import { canonicalizeJcs } from "@/domain/forensics/jcs";
import type { EvidenceSegmentV2 } from "@/domain/forensics/evidence-segment-v2";
import { browserTransport } from "../api";
import { fetchReplayRecord, replayStepsFor, type ReplayOutcome } from "../replay";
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
  try {
    if (!current()) return ended;
    const work = await readTeacherWorkReceipt(target.documentId, current, { fetchImpl });
    if (!current()) return ended;
    if (work.kind !== "ready") return { kind: work.kind };
    if (work.assignmentId !== target.assignmentId || work.studentId !== target.studentId ||
        (work.state !== "predano" && work.state !== "nakon_roka") || work.submission.kind !== "potvrdeno") return unavailable;
    const { payload, payloadDigestSha256 } = work.submission.receipt;
    if (payload.assignmentId !== target.assignmentId || payload.documentId !== target.documentId ||
        payload.revision !== target.revision || await sha256WebCrypto(target.document) !== payload.artifactSha256 ||
        await sha256WebCrypto(canonicalizeJcs(payload)) !== payloadDigestSha256) return unavailable;
    const read = await fetchReplayRecord(target.documentId, current, fetchImpl, payload.evidenceHeadSegmentHash);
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
    if (final.documentId !== target.documentId || final.finalDocumentHash !== payload.artifactSha256) return unavailable;
    return { kind: "ok", player, sessions };
  } catch {
    return unavailable;
  }
}
