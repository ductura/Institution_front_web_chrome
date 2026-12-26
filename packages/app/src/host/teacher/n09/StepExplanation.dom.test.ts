// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { replayStepReferences, type ReplayPlayer } from "@/client/replay-record/replay-player";
vi.mock("@/client/replay-record/replay-player", () => ({
  replayStepReferences: () => ({ at: (step: number) => ({ segmentHash: "a".repeat(64), sequence: 1, step }) }),
}));
import { stepNotes, stepInput, type StepNote } from "@/client/step-explanations";
import { StepAccess, StepNotes, StepExplanation } from "./StepExplanation";
import { stepExplanationHr as t } from "./step-explanation.messages.hr";

let record: ReplayPlayer;
let row: StepNote;
const host = document.createElement("div");
let root: ReturnType<typeof createRoot>;
let active = true;
const current = () => active;
const stepOf = (n: number) => n;
beforeAll(async () => {
  record = {} as ReplayPlayer;
  const input = stepInput([], replayStepReferences(record)!.at(1)!, "Moja bilješka")!;
  row = { ...input, id: "00000000-0000-4000-8000-000000000001", at: "2026-03-01T10:00:00.000Z" };
});
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  root = createRoot(host);
  active = true;
  vi.spyOn(stepNotes, "list").mockResolvedValue({ kind: "ok", rows: [row] });
  vi.spyOn(stepNotes, "send").mockResolvedValue({ kind: "ok" });
});
afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
});
async function render(step: number, own = true, pinned = false, documentId = "work") {
  await act(async () => root.render(h(StepAccess.Provider, { value: { documentId, own, current } },
    h(StepNotes, { record, stepOf, pinned, children: h(StepExplanation, { step }) }))));
}
const click = async (label: string) => {
  const button = [...host.querySelectorAll("button")].find(b => b.textContent === label);
  expect(button).toBeTruthy();
  await act(async () => button!.click());
};
it("never displays a note on another step of the same segment, or an editor for a reader", async () => {
  await render(1, false);
  expect(host.textContent).toContain(row.text);
  expect(host.querySelector("button")).toBeNull();
  await render(2, false);
  expect(host.textContent).toBe("");
  await render(1, true, true);
  expect(host.querySelector("button")).toBeNull();
  expect(stepNotes.list).toHaveBeenCalledTimes(1);
});
it("keeps a local draft with its original step and reloads a conflict without sending twice", async () => {
  await render(1);
  await click(t.change);
  const updated = { ...row, id: "00000000-0000-4000-8000-000000000002", supersedes: row.id, text: "Druga kartica" };
  vi.mocked(stepNotes.list).mockResolvedValue({ kind: "ok", rows: [row, updated] });
  vi.mocked(stepNotes.send).mockResolvedValue({ kind: "changed" });
  await render(2);
  expect(host.querySelector("textarea")).toBeNull();
  await render(1);
  await click(t.save);
  expect(stepNotes.send).toHaveBeenCalledExactlyOnceWith("work", expect.objectContaining({ eventId: row.eventId, supersedes: row.id }));
  expect(host.textContent).toContain(t.conflict);
  expect(host.textContent).toContain(updated.text);
  expect(host.querySelector("textarea")?.value).toBe(row.text);
  vi.mocked(stepNotes.send).mockResolvedValue({ kind: "ok" });
  await click(t.save);
  expect(stepNotes.send).toHaveBeenCalledTimes(2);
  expect(stepNotes.send).toHaveBeenLastCalledWith("work", expect.objectContaining({ text: row.text, supersedes: updated.id }));
  await click(t.change);
  await render(1, true, false, "next");
  expect(host.querySelector("textarea")).toBeNull();
});
it("does not submit after sign-out", async () => {
  await render(1);
  await click(t.change);
  active = false;
  await click(t.save);
  expect(stepNotes.send).not.toHaveBeenCalled();
});
