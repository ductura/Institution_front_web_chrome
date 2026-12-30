import { beforeAll, describe, expect, it, vi } from "vitest";
import { canonicalizeJcs } from "@/domain/forensics/jcs";
import vectors from "../migration-contract-vectors.generated.json" with { type: "json" };
import { REPLAY_PAGE_FORMAT } from "../replay";
import type { SubmissionReceipt } from "../submission";
import { receiptFactsFor, loadSubmittedReplay, loadSubmittedVersion, loadTeacherReceiptReplay } from "./submitted-replay";
import { buildRecord, jcsOf, RECORD_DOCUMENT_ID, recordSchema, sha, startNode } from "./replay-record.fixture";

beforeAll(() => { vi.stubGlobal("location", { origin: "http://localhost" }); });

// The server checks its stored signature. Use the contract's invented envelope and an invented chain here.
const vector = vectors.find((v) => v.route === "submission.submit-second.post" && v.name === "submitted")!;
const { receipt } = vector.response.body as { receipt: SubmissionReceipt };
const record = buildRecord(startNode, [
  { at: "10:00", events: [{ edit: (tr) => void tr.insert(17, recordSchema.text("X")) }] },
]);
const target = {
  document: jcsOf(record.ends[0]!), documentId: RECORD_DOCUMENT_ID,
  assignmentId: receipt.payload.assignmentId, studentId: "00000000-0000-4000-8000-0000000000e1", revision: receipt.payload.revision,
};
const payload = {
  ...receipt.payload, documentId: target.documentId, artifactSha256: sha(target.document),
  evidenceHeadSegmentHash: record.head!.segmentHash,
};
const work = {
  assignmentId: target.assignmentId, documentId: target.documentId, studentId: target.studentId,
  studentName: "Sintetična Studentica", state: "predano", prevDocumentId: null, nextDocumentId: null,
};
const page = {
  replayFormat: REPLAY_PAGE_FORMAT, segmentCount: 1, head: record.head, from: 0, next: null,
  startDocument: jcsOf(startNode), segments: record.segments, resumeDocuments: {},
};
function replies(value = payload, digest = sha(canonicalizeJcs(value))) {
  return vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(work))
    .mockResolvedValueOnce(Response.json({ state: "potvrdeno", receipt: { ...receipt, payload: value, payloadDigestSha256: digest } }))
    .mockResolvedValueOnce(Response.json(page));
}

describe("teacher playback of the opened submission", () => {
  it("presents the same five values for two independent receipt reads without another request", async () => {
    const teacher = replies();
    const student = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(page));
    const signed = { ...receipt, payload, payloadDigestSha256: sha(canonicalizeJcs(payload)) };
    const { documentId, revision, assignmentId } = target;
    const one = await loadTeacherReceiptReplay(documentId, revision, () => true, teacher);
    const two = await loadSubmittedVersion(documentId, revision, signed, { role: "student", assignmentId }, () => true, student);
    if (one.kind !== "ok" || two.kind !== "ok") throw new Error("Missing record");
    expect(one.player).not.toBe(two.player);
    for (const { player } of [one, two]) {
      expect(player.total).toBe(1);
      expect(receiptFactsFor(player, revision)).toEqual({
        revision, segments: 1, artifact: payload.artifactSha256, head: payload.evidenceHeadSegmentHash,
      });
    }
    expect(teacher).toHaveBeenCalledTimes(3);
    expect(student).toHaveBeenCalledTimes(1);
  });

  it("plays the matching head and document, without putting hashes into a URL", async () => {
    const transport = replies();
    const result = await loadSubmittedReplay(target, () => true, transport);
    expect(result.kind).toBe("ok");
    expect(transport).toHaveBeenCalledTimes(3);
    for (const [url] of transport.mock.calls) expect(String(url)).not.toMatch(/[a-f0-9]{64}/);
  });

  it("never fetches a live fallback for another submission, different bytes or an invalid receipt digest", async () => {
    for (const transport of [replies({ ...payload, revision: payload.revision - 1 }),
      replies({ ...payload, artifactSha256: sha("other") }), replies(payload, sha("other"))]) {
      expect(await loadSubmittedReplay(target, () => true, transport)).toEqual({ kind: "unavailable" });
      expect(transport).toHaveBeenCalledTimes(2);
    }
    // For a version before the current one only its history is asked; this answer is no history.
    const newer = replies({ ...payload, revision: payload.revision + 1 });
    expect(await loadSubmittedReplay(target, () => true, newer)).toEqual({ kind: "unavailable" });
    expect(newer).toHaveBeenCalledTimes(3);
    expect(String(newer.mock.calls[2]![0])).toContain("submission-history");
  });

  it("rejects a changed head or a verified chain whose final document differs", async () => {
    const mismatch = replies({ ...payload, evidenceHeadSegmentHash: sha("newer") });
    expect(await loadSubmittedReplay(target, () => true, mismatch)).toEqual({ kind: "unavailable" });
    const earlier = jcsOf(startNode);
    const wrong = replies({ ...payload, artifactSha256: sha(earlier) });
    expect(await loadSubmittedReplay({ ...target, document: earlier }, () => true, wrong)).toEqual({ kind: "damaged", part: 1, parts: 1 });
    expect(wrong).toHaveBeenCalledTimes(3);
  });

  it("stops a closed panel before reading its replay", async () => {
    const transport = replies();
    expect(await loadSubmittedReplay(target, () => transport.mock.calls.length < 2, transport)).toEqual({ kind: "signedOut" });
    expect(transport).toHaveBeenCalledTimes(2);
  });
});

describe("dedicated revision links", () => {
  it("uses the current teacher receipt and never plays the live record for a superseded revision", async () => {
    expect((await loadTeacherReceiptReplay(target.documentId, target.revision, () => true, replies())).kind).toBe("ok");
    const newer = replies({ ...payload, revision: payload.revision + 1 });
    expect((await loadTeacherReceiptReplay(target.documentId, target.revision, () => true, newer)).kind).toBe("unavailable");
    expect(newer).toHaveBeenCalledTimes(3);
    for (const [url] of newer.mock.calls) expect(String(url)).not.toContain("evidence/replay");
  });

  it("accepts a student's matching receipt without any teacher reads or live fallback", async () => {
    const signed = { ...receipt, payload, payloadDigestSha256: sha(canonicalizeJcs(payload)) };
    const student = { role: "student", assignmentId: target.assignmentId } as const;
    const transport = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(page));
    expect((await loadSubmittedVersion("other", target.revision, signed, student, () => true, transport)).kind).toBe("unavailable");
    expect((await loadSubmittedVersion(target.documentId, target.revision + 1, signed, student, () => true, transport)).kind).toBe("unavailable");
    expect(transport).not.toHaveBeenCalled();
    expect((await loadSubmittedVersion(target.documentId, target.revision, signed, student, () => true, transport)).kind).toBe("ok");
    expect(transport).toHaveBeenCalledTimes(1);
    expect(String(transport.mock.calls[0]![0])).not.toContain("teacher");
  });
});

it("withholds the player if the view closes while accepting the discussion projection", async () => {
  let open = true;
  const accept = vi.fn(() => { open = false; });
  const result = await loadTeacherReceiptReplay(target.documentId, target.revision, () => open, replies(), target,
    undefined, undefined, { receipt: { payload, payloadDigestSha256: sha(canonicalizeJcs(payload)) }, accept });
  expect(accept).toHaveBeenCalledOnce();
  expect(result.kind).toBe("signedOut");
});
