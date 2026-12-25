import { beforeEach, expect, it, vi } from "vitest";
import { changedRows } from "@/components/editor/diff/pair-blocks";
import { changedText, pendingItems, planSummary } from "./RevisionReview";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/client/api", () => ({ createApi: () => api }));

const comparison = { work: { documentId: "rad", revision: 6 }, assignmentId: "zadatak", round: 2 };
const submitted = { kind: "submission", attempt: 2, revision: 4, receipt: null };
beforeEach(() => { api.mockReset(); });

it("selects the returned attempt even when an older submission and withdrawal exist", async () => {
  api.mockResolvedValueOnce({ ok: true, body: { events: [
    { ...submitted, attempt: 1, revision: 1 }, { ...submitted, kind: "withdrawal", attempt: 1 }, submitted,
  ] } }).mockResolvedValueOnce({ ok: true, body: { from: 4, to: 6, blocks: [] } });
  expect(await changedText(comparison)).toEqual({ from: 4, blocks: [] });
  expect(api).toHaveBeenLastCalledWith("work.compare.get", {
    params: { documentId: "rad" }, query: { from: "4", to: "6" }, body: undefined,
  });
});

it("does not compare unrelated attempts, another document or a later server version", async () => {
  for (const event of [{ ...submitted, attempt: 3 }, { ...submitted, revision: 7 },
    { ...submitted, receipt: { payload: { documentId: "drugi" } } }]) {
    api.mockResolvedValueOnce({ ok: true, body: { events: [event] } });
    expect(await changedText(comparison)).toBeNull();
  }
  expect(api).toHaveBeenCalledTimes(3);
});

it("distinguishes unchanged work from an invalid comparison", async () => {
  api.mockResolvedValueOnce({ ok: true, body: { events: [{ ...submitted, revision: 6 }] } });
  expect(await changedText(comparison)).toEqual({ from: 6, blocks: [] });
  api.mockResolvedValueOnce({ ok: true, body: { events: [submitted] } })
    .mockResolvedValueOnce({ ok: true, body: { from: 4, to: 5, blocks: [] } });
  expect(await changedText(comparison)).toBeNull();
});

it("pairs matching blocks and keeps a removed heading separate from a new paragraph", () => {
  expect(changedRows([
    { kind: "paragraph", change: "unchanged", text: "A" },
    { kind: "heading", level: 2, change: "removed", text: "B" },
    { kind: "paragraph", change: "added", text: "C" },
    { kind: "paragraph", change: "removed", text: "D" },
    { kind: "paragraph", change: "added", text: "E" },
  ])).toEqual([{ before: "B" }, { after: "C" }, { before: "D", after: "E" }]);
  expect(changedRows([
    { kind: "paragraph", change: "removed", text: "Mreža ima tri razine." },
    { kind: "paragraph", change: "removed", text: "Birani su iz popisa." },
    { kind: "paragraph", change: "added", text: "Birani su iz javnog popisa." },
  ])).toEqual([{ before: "Mreža ima tri razine." }, { before: "Birani su iz popisa.", after: "Birani su iz javnog popisa." }]);
});

it("uses the last response or decision for each item", () => {
  const item = { id: "1", position: 1, text: "Izvor", nodeId: null, steps: [] };
  const reply = { seq: 1, kind: "response", state: "kept", text: "Izvor je u bilješci.", createdAt: "" } as const;
  const decision = { ...reply, seq: 2, kind: "decision", state: "returned" } as const;
  const waiting = { ...item, id: "2", steps: [reply] };
  const returned = { ...item, id: "3", steps: [reply, decision] };
  expect(pendingItems([item, waiting, returned, { ...item, id: "4", steps: [reply, { ...decision, state: "accepted" }] }]))
    .toEqual({ todo: [item, returned], waiting: [waiting] });
});

it("keeps actionable, waiting and accepted plan items distinct", () => {
  expect(planSummary(1, 0)).toContain("Za doradu");
  expect(planSummary(1, 1)).toContain("Poslani odgovori");
  expect(planSummary(0, 1)).toContain("nastavnikov pregled");
  expect(planSummary(0, 0)).toBe("Sve stavke plana su prihvaćene.");
});
