import { beforeAll, describe, expect, it, vi } from "vitest";
import { canonicalizeJcs } from "@/domain/forensics/jcs";
import vectors from "../migration-contract-vectors.generated.json" with { type: "json" };
import { fetchReplayRecord, REPLAY_PAGE_FORMAT } from "../replay";
import type { SubmissionReceipt } from "../submission";
import { buildRecord, jcsOf, RECORD_DOCUMENT_ID, recordSchema, sha, startNode } from "./replay-record.fixture";
import { loadSubmittedVersion, loadTeacherReceiptReplay, receiptFactsFor } from "./submitted-replay";

beforeAll(() => { vi.stubGlobal("location", { origin: "http://localhost" }); });

const vector = vectors.find((v) => v.route === "submission.submit-second.post" && v.name === "submitted")!;
const { receipt } = vector.response.body as { receipt: SubmissionReceipt };
const { assignmentId, principalId: studentId } = receipt.payload;
const letter = (at: string, text: string) => ({ at, events: [{ edit: (tr: { insert: (pos: number, node: ReturnType<typeof recordSchema.text>) => unknown }) => void tr.insert(17, recordSchema.text(text)) }] });
// Five invented segments; versions 1, 2 and 3 were submitted after segments 1, 3 and 5.
const record = buildRecord(startNode, [
  letter("10:00", "A"), letter("10:10", "B"), letter("10:20", "C"), letter("10:30", "D"), letter("10:40", "E"),
]);
const hashes = record.segments.map((segment) => sha(segment));
const END = [0, 1, 3, 5];
const sessions = [
  { number: 1, firstIndex: 0, lastIndex: 0, startedAt: "2026-10-01T10:00:00.000Z", endedAt: "2026-10-01T10:05:00.000Z" },
  { number: 2, firstIndex: 1, lastIndex: 3, startedAt: "2026-10-01T10:10:00.000Z", endedAt: "2026-10-01T10:35:00.000Z" },
  { number: 3, firstIndex: 4, lastIndex: 4, startedAt: "2026-10-01T10:40:00.000Z", endedAt: "2026-10-01T10:45:00.000Z" },
];

const submissionId = (attempt: number) => `5b0c3e2a-7d14-4f6b-9a8e-1c2d3e4f5a0${attempt}`;
type Payload = SubmissionReceipt["payload"];
function signed(revision: number, change: Partial<Payload> = {}, digest?: string): SubmissionReceipt {
  const end = END[revision]!;
  const payload = {
    ...receipt.payload, documentId: RECORD_DOCUMENT_ID, revision, submissionId: submissionId(revision),
    artifactSha256: sha(jcsOf(record.ends[end - 1]!)), evidenceHeadSegmentHash: hashes[end - 1]!, ...change,
  } as Payload;
  return { ...receipt, payload, payloadDigestSha256: digest ?? sha(canonicalizeJcs(payload)) };
}
const submitted = (revision: number, more: Record<string, unknown> = {}) => ({
  kind: "submission", id: submissionId(revision), attempt: revision, submissionId: submissionId(revision), revision,
  at: "2026-10-01T11:00:00.000Z", afterDeadline: false, receipt: signed(revision), ...more,
});
const withdrawalVector = vectors.find((v) => v.route === "teacher.submission-history.get" && v.name === "history")!;
const withdrawal = (withdrawalVector.response.body as { events: { kind: string }[] }).events.find((e) => e.kind === "withdrawal")!;
const withdrawn = (revision: number) => ({ ...withdrawal, attempt: revision, submissionId: submissionId(revision), revision });
const all = () => [submitted(1), submitted(2), submitted(3)];

type Setup = { events?: unknown[]; history?: Response; segments?: string[]; pageSize?: number; conflictOnce?: boolean; page?: (from: number) => object };
function server({ events = all(), history, segments = record.segments, pageSize = 2, conflictOnce = false, page = () => ({}) }: Setup = {}) {
  const calls: string[] = [];
  let conflict = conflictOnce;
  const head = { segmentHash: sha(segments.at(-1)!), segmentCount: segments.length };
  const transport = vi.fn(async (input: URL | RequestInfo, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (/submission[-/]history/.test(url)) {
      calls.push("history");
      const student = !url.includes("/teacher/");
      return history ?? Response.json(student ? { withdrawalAllowed: false, dueAt: "2026-12-20T22:59:00.000Z", events } : { events });
    }
    if (url.includes("evidence/replay")) {
      const body = JSON.parse(String(init?.body ?? await (input as Request).text())) as { from: number; head?: unknown };
      calls.push(`page ${body.from}`);
      if (body.from > 0) expect(body.head).toEqual(head);
      if (conflict && body.from > 0) {
        conflict = false;
        return Response.json({ code: "record_changed" }, { status: 409 });
      }
      const to = Math.min(body.from + pageSize, segments.length);
      return Response.json({
        replayFormat: REPLAY_PAGE_FORMAT, segmentCount: segments.length, head, from: body.from, next: to < segments.length ? to : null,
        startDocument: body.from === 0 ? jcsOf(startNode) : null, segments: segments.slice(body.from, to), resumeDocuments: {},
        ...(body.from === 0 ? { sessions } : {}), ...page(body.from),
      });
    }
    calls.push("other");
    return new Response(null, { status: 404 });
  }) as unknown as typeof fetch;
  return { transport, calls };
}
const teacher = { role: "teacher", assignmentId, studentId } as const;
const student = { role: "student", assignmentId } as const;
const play = (revision: number, transport: typeof fetch, scope: typeof teacher | typeof student = teacher, opened?: string) =>
  loadSubmittedVersion(RECORD_DOCUMENT_ID, revision, signed(3), scope, () => true, transport, undefined, opened);

describe("a version submitted before the current one (ARH-R1)", () => {
  it.each([teacher, student])("plays exactly its own part of the record for the $role", async (scope) => {
    for (const revision of [1, 2]) {
      const { transport, calls } = server();
      const outcome = await play(revision, transport, scope);
      if (outcome.kind !== "ok") throw new Error(outcome.kind);
      const end = END[revision]!;
      expect(outcome.player.total).toBe(end);
      expect(receiptFactsFor(outcome.player, revision)).toEqual({
        revision, segments: end, artifact: signed(revision).payload.artifactSha256, head: hashes[end - 1],
      });
      expect(receiptFactsFor(outcome.player, revision + 1)).toBeNull();
      expect(receiptFactsFor({ ...outcome.player }, revision)).toBeNull();
      expect(outcome.player.end).toBe("complete");
      expect(outcome.player.documentAt(end)).toEqual(record.ends[end - 1]!.toJSON());
      // Pages after the version's own end are never asked for.
      expect(calls).toEqual(revision === 1 ? ["history", "page 0"] : ["history", "page 0", "page 2"]);
    }
  });

  it("plays the current version as the whole record, without the history", async () => {
    const { transport, calls } = server();
    const outcome = await play(3, transport);
    expect(outcome.kind === "ok" && outcome.player.total).toBe(5);
    expect(calls).toEqual(["page 0", "page 2", "page 4"]);
  });

  it("asks nothing for a version newer than the current one or another work", async () => {
    const { transport, calls } = server();
    expect((await loadSubmittedVersion(RECORD_DOCUMENT_ID, 3, signed(2), teacher, () => true, transport)).kind).toBe("unavailable");
    expect((await loadSubmittedVersion("other", 1, signed(3), teacher, () => true, transport)).kind).toBe("unavailable");
    expect(calls).toEqual([]);
  });

  it("never reads the record when the history does not name one sound receipt", async () => {
    const other = "00000000-0000-4000-8000-0000000000ff";
    const cases: unknown[][] = [
      [],
      [submitted(2), submitted(3)],
      [submitted(1), withdrawn(1), submitted(3)],
      [submitted(1, { receipt: null }), submitted(3)],
      [submitted(1), submitted(1), submitted(3)],
      [submitted(1), submitted(2, { attempt: 1 }), submitted(3)],
      [submitted(1), submitted(2, { submissionId: submissionId(1) }), submitted(3)],
      ...[{ documentId: "other" }, { assignmentId: other }, { principalId: other }, { submissionId: other }, { revision: 2 }]
        .map((change) => [submitted(1, { receipt: signed(1, change) }), submitted(3)]),
      [submitted(1, { receipt: signed(1, {}, sha("other")) }), submitted(3)],
    ];
    for (const [i, events] of cases.entries()) {
      const { transport, calls } = server({ events });
      expect(await play(1, transport), `case ${i}`).toEqual({ kind: "unavailable" });
      expect(calls, `case ${i}`).toEqual(["history"]);
    }
  });

  it("takes the latest attempt of a revision submitted twice, and the earlier one if that was withdrawn", async () => {
    const id = submissionId(2);
    const again = submitted(1, { id, submissionId: id, attempt: 2, receipt: signed(1, { submissionId: id, artifactSha256: sha("other") }) });
    expect((await play(1, server({ events: [submitted(1), again, submitted(3)] }).transport)).kind).toBe("damaged");
    expect((await play(1, server({ events: [submitted(1), again, withdrawn(2), submitted(3)] }).transport)).kind).toBe("ok");
  });

  it("refuses a head the record does not hold, another final text or bytes other than the opened ones", async () => {
    const missing = server({ events: [submitted(1, { receipt: signed(1, { evidenceHeadSegmentHash: sha("gone") }) }), submitted(3)] });
    expect(await play(1, missing.transport)).toEqual({ kind: "unavailable" });
    expect(missing.calls).toEqual(["history", "page 0", "page 2", "page 4"]);
    const text = server({ events: [submitted(1, { receipt: signed(1, { artifactSha256: sha("other") }) }), submitted(3)] });
    expect(await play(1, text.transport)).toEqual({ kind: "damaged", part: 1, parts: 1 });
    const opened = server();
    expect(await play(1, opened.transport, teacher, jcsOf(record.ends[4]!))).toEqual({ kind: "unavailable" });
    expect(opened.calls).toEqual(["history"]);
    expect((await play(1, server().transport, teacher, jcsOf(record.ends[0]!))).kind).toBe("ok");
  });

  it("refuses a changed segment inside the version, even though its head is found", async () => {
    const segments = [...record.segments];
    segments[1] = segments[1]!.replace(/"finalDocumentHash":"[0-9a-f]{4}/, '"finalDocumentHash":"0000');
    expect(segments[1]).not.toBe(record.segments[1]);
    const { transport, calls } = server({ segments });
    expect(await play(2, transport)).toEqual({ kind: "damaged", part: 2, parts: 3 });
    expect(calls).toEqual(["history", "page 0", "page 2"]);
  });

  it("starts again after a changed record and keeps nothing of the first reading", async () => {
    const { transport, calls } = server({ conflictOnce: true });
    const outcome = await play(2, transport);
    expect(outcome.kind === "ok" && outcome.player.total).toBe(3);
    expect(calls).toEqual(["history", "page 0", "page 2", "page 0", "page 2"]);
  });

  it("says the session has ended, and reads nothing more", async () => {
    const refused = server({ history: Response.json({ code: "unauthorized" }, { status: 401 }) });
    expect(await play(1, refused.transport)).toEqual({ kind: "signedOut" });
    const closed = server();
    expect(await loadSubmittedVersion(RECORD_DOCUMENT_ID, 1, signed(3), teacher, () => closed.calls.length < 1, closed.transport)).toEqual({ kind: "signedOut" });
    expect(closed.calls).toEqual(["history"]);
  });

  it("does not show the first page early, since it may hold later text", async () => {
    const show = vi.fn();
    const { transport } = server();
    const outcome = await loadSubmittedVersion(RECORD_DOCUMENT_ID, 2, signed(3), teacher, () => true, transport, show);
    expect(outcome.kind).toBe("ok");
    expect(show).not.toHaveBeenCalled();
  });

  it("shows the verified first page of the current version early, for the teacher and the student", async () => {
    const work = { assignmentId, documentId: RECORD_DOCUMENT_ID, studentId, studentName: "Sintetična Studentica", state: "predano", prevDocumentId: null, nextDocumentId: null };
    for (const role of ["teacher", "student"] as const) {
      const { transport } = server();
      let shown = () => {};
      const early = new Promise<void>((resolve) => { shown = resolve; });
      const show = vi.fn(() => shown());
      // The second page is answered only once the beginning is on the screen.
      const held = vi.fn<typeof fetch>(async (input, init) => {
        const answer = await transport(input, init);
        if (held.mock.calls.length === (role === "teacher" ? 4 : 2)) await early;
        return answer;
      });
      if (role === "teacher") held.mockResolvedValueOnce(Response.json(work)).mockResolvedValueOnce(Response.json({ state: "potvrdeno", receipt: signed(3) }));
      const outcome = await (role === "teacher"
        ? loadTeacherReceiptReplay(RECORD_DOCUMENT_ID, 3, () => true, held, undefined, show)
        : loadSubmittedVersion(RECORD_DOCUMENT_ID, 3, signed(3), student, () => true, held, show));
      expect(outcome.kind === "ok" && outcome.player.total, role).toBe(5);
      expect(show, role).toHaveBeenCalledTimes(1);
    }
  });

  it("goes through the teacher's own reads from a link with the revision", async () => {
    const { transport, calls } = server();
    const work = { assignmentId, documentId: RECORD_DOCUMENT_ID, studentId, studentName: "Sintetična Studentica", state: "predano", prevDocumentId: null, nextDocumentId: null };
    const first = vi.fn<typeof fetch>(transport)
      .mockResolvedValueOnce(Response.json(work))
      .mockResolvedValueOnce(Response.json({ state: "potvrdeno", receipt: signed(3) }));
    const outcome = await loadTeacherReceiptReplay(RECORD_DOCUMENT_ID, 1, () => true, first);
    expect(outcome.kind === "ok" && outcome.player.total).toBe(1);
    expect(calls).toEqual(["history", "page 0"]);
  });
});

describe("what a record cut at an earlier head keeps", () => {
  const cut = async (end: number, setup: Setup = {}) => {
    const read = await fetchReplayRecord(RECORD_DOCUMENT_ID, () => true, server(setup).transport, undefined, undefined, hashes[end - 1]);
    if (read.kind !== "ok") throw new Error(read.kind);
    return read;
  };

  it("gives the openings of the work only when the last one ends at that head", async () => {
    expect((await cut(1)).sessions).toEqual(sessions.slice(0, 1));
    expect((await cut(3)).sessions).toEqual([]);
    expect((await cut(4)).sessions).toEqual(sessions.slice(0, 2));
    expect((await cut(5)).sessions).toEqual(sessions);
  });

  it("drops the marks of later segments and keeps those before the head", async () => {
    const mark = (revision: number) => ({ kind: "restore", revision, restoredFromRevision: 1 });
    const page = (from: number) => from === 0 ? { restores: { [hashes[1]!]: mark(2) } }
      : from === 2 ? { restores: { [hashes[2]!]: mark(3), [hashes[3]!]: mark(4) } } : {};
    const { record: kept } = await cut(3, { page });
    expect(Object.keys(kept.restores ?? {})).toEqual([hashes[1], hashes[2]]);
    expect(kept.head).toEqual({ segmentHash: hashes[2], segmentCount: 3 });
    expect(kept.segments).toEqual(record.segments.slice(0, 3));
  });
});
