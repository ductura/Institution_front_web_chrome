import { afterEach, expect, it, vi } from "vitest";
import { REPLAY_PAGE_FORMAT } from "@/client/replay";
import type { SubmissionReceipt } from "@/client/submission";
import vectors from "@/client/migration-contract-vectors.generated.json" with { type: "json" };
import { buildRecordV4, typeAtV4, V4_DOCUMENT_ID, V4_START_JCS } from "@/client/replay-record/replay-record-v4.fixture";
import { sha256WebCrypto } from "@/domain/forensics/crypto";
import { canonicalizeJcs } from "@/domain/forensics/jcs";
import { readReceiptReplay } from "./receipt-read";

// The fixture transport supplies a synthetic, server-confirmed envelope.
// Both routes still go through their real receipt readers and replay verifier.
const vector = vectors.find(v => v.route === "submission.submit-second.post" && v.name === "submitted")!;
const { receipt } = vector.response.body as { receipt: SubmissionReceipt };
const { assignmentId, principalId: studentId, revision } = receipt.payload;
const teacherWork = "/api/v1/teacher/works/" + V4_DOCUMENT_ID;
const teacherReceipt = "/api/v1/teacher/assignments/" + assignmentId + "/students/" + studentId + "/submission";
const studentReceipt = "/api/v1/student/assignments/" + assignmentId + "/submission";
const teacherHistory = "/api/v1/teacher/assignments/" + assignmentId + "/students/" + studentId + "/submission-history";
const studentHistory = "/api/v1/student/assignments/" + assignmentId + "/submission/history";
const evidence = "/api/v1/evidence/replay";

afterEach(() => vi.unstubAllGlobals());

it.each(["student", "teacher"] as const)("%s follows only submitted editions through a revision cycle", async role => {
  const first = "Prva predaja.";
  const edited = "Dorađena predaja.";
  const record = await buildRecordV4([[typeAtV4(1, first)], [s => s.tr.insertText(edited, 1, first.length + 1)]]);
  const confirmed = async (count: number) => {
    const payload = {
      ...receipt.payload, documentId: V4_DOCUMENT_ID, revision: revision + count - 1,
      submissionId: count === 1 ? receipt.payload.submissionId : "5b0c3e2a-7d14-4f6b-9a8e-1c2d3e4f5a02",
      artifactSha256: JSON.parse(record.segments[count - 1]!).finalDocumentHash,
      evidenceHeadSegmentHash: record.hashes[count - 1]!,
    };
    return { state: "potvrdeno" as const, receipt: { ...receipt, payload, payloadDigestSha256: await sha256WebCrypto(canonicalizeJcs(payload)) } };
  };
  let segmentCount = 1;
  let submission: Awaited<ReturnType<typeof confirmed>> | { state: "none" } | { state: "ceka"; revision: number; requestedAt: string } = await confirmed(1);
  let unreceipted = false;
  const calls: string[] = [];
  vi.stubGlobal("location", { origin: "http://localhost" });
  vi.stubGlobal("fetch", async (input: URL | Request | string) => {
    const path = new URL(input instanceof Request ? input.url : input).pathname;
    calls.push(path);
    if (path === teacherWork) return Response.json({
      assignmentId, documentId: V4_DOCUMENT_ID, studentId, studentName: "Sintetična Studentica",
      state: submission.state === "none" ? "nije_predano" : "predano", prevDocumentId: null, nextDocumentId: null,
    });
    if (path === teacherReceipt || path === studentReceipt) return Response.json(submission);
    if (path === teacherHistory || path === studentHistory) {
      const events = [];
      for (const attempt of [1, 2]) {
        const { receipt: signed } = await confirmed(attempt);
        const { submissionId, revision: edition } = signed.payload;
        events.push({ kind: "submission", id: submissionId, attempt, submissionId, revision: edition,
          at: "2026-12-20T21:14:05.123Z", afterDeadline: false, receipt: attempt === 1 && unreceipted ? null : signed });
      }
      return Response.json(role === "teacher" ? { events } : { withdrawalAllowed: false, dueAt: "2026-12-20T22:59:00.000Z", events });
    }
    if (path === evidence) return Response.json({
      replayFormat: REPLAY_PAGE_FORMAT, segmentCount, head: { segmentCount, segmentHash: record.hashes[segmentCount - 1] },
      from: 0, next: null, startDocument: V4_START_JCS, segments: record.segments.slice(0, segmentCount), resumeDocuments: {},
    });
    return new Response(null, { status: 404 });
  });
  const read = async (edition: number, expected: "ok" | "unavailable", readsEvidence: boolean, total = segmentCount, readsHistory = false) => {
    calls.length = 0;
    const outcome = await readReceiptReplay(V4_DOCUMENT_ID, edition, { role, assignmentId }, () => true);
    const routes = role === "teacher" ? [teacherWork, teacherReceipt] : [studentReceipt];
    if (readsHistory) routes.push(role === "teacher" ? teacherHistory : studentHistory);
    expect(calls).toEqual(readsEvidence ? [...routes, evidence] : routes);
    expect(outcome.kind).toBe(expected);
    if (outcome.kind !== "ok") return;
    expect(outcome.player.total).toBe(total);
    for (let i = 1; i <= total; i++) expect(outcome.player.documentAt(i)).toEqual(record.ends[i - 1]!.toJSON());
  };

  await read(revision, "ok", true);
  submission = { state: "none" }; // Returned for changes, no current receipt.
  await read(revision, "unavailable", false);
  segmentCount = 2; // The draft has moved on while a stale receipt is still observable.
  submission = await confirmed(1);
  await read(revision, "unavailable", true);
  submission = { state: "ceka", revision: revision + 1, requestedAt: receipt.payload.requestedAt };
  await read(revision + 1, "unavailable", false);
  submission = await confirmed(2);
  await read(revision, "ok", true, 1, true); // The earlier edition, only up to its own end.
  unreceipted = true; // With no receipt in the history nothing is played in its place.
  await read(revision, "unavailable", false, 1, true);
  await read(revision + 1, "ok", true);
});
