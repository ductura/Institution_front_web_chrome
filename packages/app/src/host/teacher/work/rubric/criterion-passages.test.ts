import { describe, expect, it, vi } from "vitest";

import { linkedOf, readLinks, saveLinks } from "./criterion-passages";
import type { Call } from "./port";

const aids = (passages: readonly string[]) => ({ ok: true, status: 200, body: { rubricVersion: 1, criteria: [{ criterionId: "k1", passages, examples: [] }] } });
const client = (held: readonly string[], put: () => unknown = () => ({ ok: true, status: 200, body: { criterionId: "k1", passages: ["b", "c"], examples: [] } })) =>
  vi.fn(async (id: string) => (id === "teacher.work-rubric-aids.get" ? aids(held) : put())) as unknown as Call & ReturnType<typeof vi.fn>;
const puts = (call: ReturnType<typeof vi.fn>) => call.mock.calls.filter(([id]) => String(id).endsWith(".put"));

describe("paragraphs beside a criterion (OC-50)", () => {
  it("lists them in the order of the work, and a paragraph no longer there last, never dropped", () => {
    const blocks = [{ id: "a", heading: true, text: "Uvod" }, { id: "b", heading: false, text: "Prvi" }, { id: "c", heading: false, text: "Drugi" }];
    expect(linkedOf(blocks, ["x", "c", "a"])).toEqual([{ id: "a", text: "Uvod", ordinal: 1 }, { id: "c", text: "Drugi", ordinal: 3 }, { id: "x", text: null, ordinal: null }]);
  });

  it("writes the whole list once, only over the list the teacher started from", async () => {
    const call = client(["b"]);
    expect(await saveLinks(call, "d1", "k1", 1, null, ["b"], ["b", "c"])).toEqual({ kind: "saved", passages: ["b", "c"] });
    expect(puts(call)).toEqual([["teacher.work-rubric-passages-for-version.put", {
      params: { documentId: "d1", criterionId: "k1" }, query: undefined,
      body: { expectedSubmissionId: null, expectedRubricVersion: 1, passages: ["b", "c"] },
    }]]);
    const other = client(["z"]);
    expect(await saveLinks(other, "d1", "k1", 1, null, ["b"], ["b", "c"])).toMatchObject({ kind: "changed" });
    expect(puts(other)).toHaveLength(0);
  });

  it("refuses a change between GET and PUT even when the new rubric reuses the id, without retrying another route", async () => {
    const submission = "00000000-0000-4000-8000-000000000001";
    let version = 1;
    const call = vi.fn(async (id: string, input: { body?: { expectedRubricVersion?: number } }) => {
      if (id === "teacher.work-rubric-aids.get") {
        const previous = aids(["b"]);
        version++;
        return previous;
      }
      return input.body?.expectedRubricVersion !== version
        ? { ok: false, status: 409, code: "conflict" }
        : { ok: true, status: 200, body: { criterionId: "k1", passages: ["c"], examples: [] } };
    }) as unknown as Call & ReturnType<typeof vi.fn>;
    expect(await saveLinks(call, "d1", "k1", 1, submission, ["b"], ["c"])).toEqual({ kind: "conflict" });
    expect(call.mock.calls.map(([id]) => id)).toEqual(["teacher.work-rubric-aids.get", "teacher.work-rubric-passages-for-version.put"]);
    expect(call.mock.calls[1]?.[1].body).toEqual({ expectedSubmissionId: submission, expectedRubricVersion: 1, passages: ["c"] });
  });

  it("does not write again what an earlier lost answer had already written", async () => {
    const call = client(["c", "b"]);
    expect(await saveLinks(call, "d1", "k1", 1, null, [], ["b", "c"])).toMatchObject({ kind: "saved" });
    expect(puts(call)).toHaveLength(0);
  });

  it.each([[401, "signedOut"], [404, "gone"], [422, "failed"], [503, "unconfirmed"]])("tells a %i apart as %s", async (status, kind) => {
    expect(await saveLinks(client([], () => ({ ok: false, status, code: "x" })), "d1", "k1", 1, null, [], ["b"])).toMatchObject({ kind });
  });

  it("a read that fails is said to be unavailable and nothing is written over it", async () => {
    const call = vi.fn(async () => ({ ok: false, status: 503, code: "unavailable" })) as unknown as Call & ReturnType<typeof vi.fn>;
    expect(await readLinks(call, "d1")).toEqual({ kind: "unavailable" });
    expect(await saveLinks(call, "d1", "k1", 1, null, [], ["b"])).toEqual({ kind: "failed" });
    expect(puts(call)).toHaveLength(0);
  });
  it("an expired sign-in is told as such already by the read before the write", async () => {
    const call = vi.fn(async () => ({ ok: false, status: 401, code: "unauthorized" })) as unknown as Call & ReturnType<typeof vi.fn>;
    expect(await saveLinks(call, "d1", "k1", 1, null, [], ["b"])).toEqual({ kind: "signedOut" });
    expect(puts(call)).toHaveLength(0);
  });

  it("rejects a reused criterion id before writing or treating a matching list as saved", async () => {
    for (const held of [["a"], ["b"], ["c"]]) {
      const call = client(held);
      expect(await saveLinks(call, "d1", "k1", 2, null, ["a"], ["b"])).toMatchObject({ kind: "otherVersion" });
      expect(puts(call)).toHaveLength(0);
    }
  });

  it("a criterion of another rubric version is never written to", async () => {
    const call = client([]);
    expect(await saveLinks(call, "d1", "k9", 1, null, [], ["b"])).toEqual({ kind: "gone" });
    expect(puts(call)).toHaveLength(0);
  });
});
