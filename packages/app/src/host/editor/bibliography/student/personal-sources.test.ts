import { createHash } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import { revisionZeroDocumentV4, revisionZeroDocumentV5, REVISION_ZERO_V4_SHA256, REVISION_ZERO_V5_SHA256 } from "@/domain/document/revision-zero";
import { canonicalizeJcs } from "../../../../../../editor-core/src/document/forensics/jcs";
import { bibSources } from "./bibliography-model";
import { personalSources } from "./personal-sources";

const api = vi.hoisted(() => ({ call: vi.fn(), open: vi.fn() }));
vi.mock("@/client/api", () => ({ createApi: () => api.call }));
vi.mock("@/client/evidence-ingest", () => ({ openWork: api.open }));

const assignment = "44444444-4444-4444-8444-444444444444";
const first = "11111111-1111-4111-8111-111111111111";
const second = "22222222-2222-4222-8222-222222222222";
const sources = [first, second].map(id => ({
  id, type: "article", authors: [{ kind: "person", family: "Primjer", given: "Ana" }],
  year: 2020, title: "Ogledni članak", journal: "Ogledni časopis",
}));
const pair = bibSources({ attrs: { sources } });
const hash = "a".repeat(64);

function sample(version = 4) {
  const zero = version === 4 ? revisionZeroDocumentV4() : revisionZeroDocumentV5();
  const document = { ...zero, sources } as typeof zero;
  const before = { revision: 2, segmentHash: hash, localSeq: 2, document };
  const bytes = new TextEncoder().encode(canonicalizeJcs(document));
  const work = {
    documentId: "doc", schemaVersion: version, currentRevision: 2, lastSequenceTo: 2, headSegmentHash: hash,
    submitted: false, lastSignedAt: "2026-10-12T08:02:00.000Z",
    revisionZeroHash: version === 4 ? REVISION_ZERO_V4_SHA256 : REVISION_ZERO_V5_SHA256,
    document: bytes, documentHash: createHash("sha256").update(bytes).digest("hex"),
  };
  return { before, work };
}

const check = (before = sample().before) => personalSources(assignment, "doc", before, pair[0]!, pair[1]!);
const solo = { ok: true, body: { state: "disabled" } };
const listed = (rows: object[]) => ({ ok: true, body: { sources: rows } });

beforeEach(() => {
  api.call.mockReset().mockImplementation(route => route === "student.work-team.get" ? solo : listed([]));
  api.open.mockReset().mockResolvedValue({ status: "opened", work: sample().work });
});

it.each([4, 5])("accepts only a verified personal v%i pair absent from the complete register", async version => {
  const { before, work } = sample(version);
  api.open.mockResolvedValue({ status: "opened", work });
  expect(await check(before)).toBe(true);
  expect(api.open).toHaveBeenCalledWith(assignment);
  expect(api.call.mock.calls.map(([id]) => id)).toEqual(["student.work-team.get", "student.work-source-entries.get"]);
  expect(api.call.mock.calls.every(([, input]) => input.params.assignmentId === assignment)).toBe(true);
});

it.each(["member", "none", "pending"])("refuses team state %s before reading the work", async state => {
  api.call.mockResolvedValueOnce({ ok: true, body: { state } });
  expect(await check()).toBe(false);
  expect(api.open).not.toHaveBeenCalled();
});

it("refuses a refusal, a changed source, a foreign work, an unsigned revision, or stale bytes", async () => {
  api.open.mockResolvedValueOnce({ status: "not_found" });
  expect(await check()).toBe(false);
  const { before, work } = sample();
  for (const change of [{ documentId: "foreign" }, { headSegmentHash: "b".repeat(64) }, { currentRevision: 1 },
    { lastSignedAt: undefined }, { submitted: true }, { revisionZeroHash: undefined },
    { documentHash: "a".repeat(64) }, { schemaVersion: 3 }]) {
    api.open.mockResolvedValueOnce({ status: "opened", work: { ...work, ...change } });
    expect(await check()).toBe(false);
  }
  expect(await check({ ...before, revision: 0 })).toBe(false);
  expect(await personalSources(assignment, "doc", before, pair[0]!, { ...pair[1]!, raw: { ...pair[1]!.raw, title: "Drugi" } })).toBe(false);
});

it("blocks both registered ids, recommendations, incomplete rows, mismatched ids and an unavailable list", async () => {
  const row = { id: first, record: { id: first }, missing: ["year"], requirement: "recommended" };
  for (const reply of [{ ok: false, status: 404 }, { ok: false, status: 503 }, listed([row]),
    listed([{ id: second, record: { id: second } }]), listed([{ id: assignment, record: { id: second } }])]) {
    api.call.mockResolvedValueOnce(solo).mockResolvedValueOnce(reply);
    expect(await check()).toBe(false);
  }
});
