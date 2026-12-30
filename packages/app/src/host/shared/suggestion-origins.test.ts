import { expect, it, vi } from "vitest";
import type { Suggestion } from "@/components/editor/suggestions";
import { createTextAnchor } from "../../../../editor-core/src/document/collaboration";
import { readSuggestionOrigins } from "./suggestion-origins";

const nodeId = "11111111-1111-4111-8111-111111111111";
const range = { suggestionId: "5a5a5a5a-0000-4000-8000-000000000001", nodeId, start: 2, end: 5, source: "teacher-suggestion" };
const block = { id: nodeId, text: "🌊dan" };
const snapshot = { documentId: "doc-a", revision: 6, blocks: [block] };
const accepted: Suggestion = {
  id: range.suggestionId, number: 2, replacement: "dan", state: "accepted", isOwn: false, rowSeq: 1,
  madeAt: "2026-10-10T10:00:00.000Z",
  anchor: createTextAnchor({ nodeId: nodeId as never, nodeText: "noć", start: 0, end: 3 }),
};
function port(ranges: unknown[], revision = 6, status = 200) {
  return { baseUrl: "https://ductura.test", fetchImpl: vi.fn<typeof fetch>(async () =>
    new Response(JSON.stringify({ revision, ranges }), { status, headers: { "content-type": "application/json" } })) };
}

it("sends only the work and revision, checks UTF-16 offsets and permits an empty range for deletion", async () => {
  const options = port([range]);
  expect(await readSuggestionOrigins(snapshot, [accepted], () => true, options)).toEqual([{ number: 2, deletion: false }]);
  expect(JSON.parse(String(options.fetchImpl.mock.calls[0]![1]!.body))).toEqual({ documentId: "doc-a", revision: 6 });
  const removed = { ...accepted, replacement: "" };
  expect(await readSuggestionOrigins(snapshot, [removed], () => true, port([{ ...range, start: 5 }]))).toEqual([{ number: 2, deletion: true }]);
  expect(await readSuggestionOrigins(snapshot, [removed], () => true, port([{ ...range, start: 1, end: 1 }]))).toBeNull();
});

it("never treats a matching string or an accepted state as a binding", async () => {
  const read = (rows: unknown[]) => readSuggestionOrigins(snapshot, [accepted], () => true, port(rows));
  expect(await read([])).toEqual([]);
  for (const patch of [{ suggestionId: "5a5a5a5a-0000-4000-8000-000000000002" }, { nodeId: "22222222-2222-4222-8222-222222222222" },
    { start: 1 }, { start: 3 }, { end: 6 }, { source: "teacher" }, { end: 0 }, { start: 2.5 }]) {
    expect(await read([{ ...range, ...patch }])).toBeNull();
  }
  expect(await read([range, range])).toBeNull();
  const check = (status: number, revision = 6) => readSuggestionOrigins(snapshot, [accepted], () => true, port([range], revision, status));
  for (const status of [401, 403, 404, 503]) expect(await check(status)).toBeNull();
  expect(await check(200, 7)).toBeNull();
  for (const blocks of [[], [block, block], [{ ...block, text: "🌊san" }]]) {
    expect(await readSuggestionOrigins({ ...snapshot, blocks }, [accepted], () => true, port([range]))).toBeNull();
  }
});

it("rejects expired access on both sides of the request and a list without a unique accepted proposal", async () => {
  const options = port([range]);
  expect(await readSuggestionOrigins(snapshot, [accepted], () => false, options)).toBeNull();
  expect(await readSuggestionOrigins(snapshot, [accepted, accepted], () => true, options)).toBeNull();
  expect(await readSuggestionOrigins(snapshot, [{ ...accepted, state: "rejected" }], () => true, options)).toBeNull();
  expect(options.fetchImpl).not.toHaveBeenCalled();
  expect(await readSuggestionOrigins(snapshot, [accepted], vi.fn(() => false).mockReturnValueOnce(true), options)).toBeNull();
  expect(options.fetchImpl).toHaveBeenCalledTimes(1);
});
