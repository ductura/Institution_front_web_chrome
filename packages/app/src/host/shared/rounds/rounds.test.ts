import { expect, it, vi } from "vitest";
import { ordered, compare } from "./Rounds";
import { receiptWork } from "./receipt";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/client/api", () => ({ createApi: () => api }));

const first = { kind: "submission", submissionId: "a", attempt: 1, revision: 3, documentId: "rad" } as const;
const second = { ...first, submissionId: "b", attempt: 2, revision: 7 };

it("orders attempts independently of withdrawals and identifies a withdrawn version", () => {
  const rows = ordered([second, { ...first, kind: "withdrawal" }, first]);
  expect(rows.map(r => r.attempt)).toEqual([1, 2]);
  expect(rows[0]?.label).toContain("povučena");
  expect(rows[1]?.label).not.toContain("povučena");
});

it("checks assignment, revision and submission before exposing the document id", () => {
  const payload = { ...first, assignmentId: "zad" };
  const entry = { ...first, receipt: { payload } };
  expect(receiptWork(entry, "zad")).toEqual({ documentId: "rad" });
  expect(receiptWork(entry, "drugi")).toEqual({});
  expect(receiptWork({ ...entry, receipt: null }, "zad")).toEqual({});
  expect(receiptWork({ ...entry, revision: 5 }, "zad")).toEqual({});
  expect(receiptWork({ ...entry, submissionId: "b" }, "zad")).toEqual({});
});

it("does not fetch an unrelated, reversed or identical revision", async () => {
  expect(await compare(first, { ...second, documentId: "drugi" })).toBeNull();
  expect(await compare(second, first)).toBeNull();
  expect(await compare(first, { ...second, revision: 3 })).toEqual([]);
  expect(api).not.toHaveBeenCalled();
  api.mockResolvedValueOnce({ ok: true, body: { from: 3, to: 8, blocks: [] } });
  expect(await compare(first, second)).toBeNull();
});
