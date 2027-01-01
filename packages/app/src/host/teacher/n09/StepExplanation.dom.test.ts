// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { replayStepReferences, type ReplayPlayer } from "@/client/replay-record/replay-player";
vi.mock("@/client/replay-record/replay-player", () => ({
  replayStepReferences: () => ({ at: (step: number) => ({ segmentHash: "a".repeat(64), sequence: 1, step }) }),
}));
import { stepNotes, stepInput, type StepNote } from "@/client/step-explanations";
import { StepAccess, StepNotes, StepExplanation, useSavedExplanations } from "./StepExplanation";
import { revisionTypeHr as r, stepExplanationHr as t } from "./step-explanation.messages.hr";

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
  await click(t.show(1));
  expect(host.textContent).toContain(row.text);
  expect(host.querySelector("button:not([aria-expanded])")).toBeNull();
  await render(2, false);
  expect(host.textContent).toBe("");
  await render(1, true, true);
  expect(host.textContent).not.toContain(row.text);
  expect(host.querySelector("button:not([aria-expanded])")).toBeNull();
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
  expect(host.textContent).not.toContain(updated.text);
  await click(t.show(1));
  expect(host.textContent).toContain(updated.text);
  await render(2);
  await render(1);
  expect(host.textContent).toContain(t.conflict);
  expect(host.textContent).not.toContain(updated.text);
  expect(host.querySelector("textarea")?.value).toBe(row.text);
  vi.mocked(stepNotes.send).mockResolvedValue({ kind: "ok" });
  await click(t.save);
  expect(stepNotes.send).toHaveBeenCalledTimes(2);
  expect(stepNotes.send).toHaveBeenLastCalledWith("work", expect.objectContaining({ text: row.text, supersedes: updated.id }));
  await click(t.change);
  await render(1, true, false, "next");
  expect(host.querySelector("textarea")).toBeNull();
});
it("tells a student with a submitted work why nothing can be written, and keeps what was written readable", async () => {
  await act(async () => root.render(h(StepAccess.Provider, { value: { documentId: "work", own: false, closed: true, current } },
    h(StepNotes, { record, stepOf, pinned: false, children: h(StepExplanation, { step: 1 }) }))));
  expect(host.textContent).toContain(t.closed);
  await click(t.show(1));
  expect(host.textContent).toContain(row.text);
  expect(host.querySelector("textarea")).toBeNull();
});
it("does not submit after sign-out", async () => {
  await render(1);
  await click(t.change);
  active = false;
  await click(t.save);
  expect(stepNotes.send).not.toHaveBeenCalled();
});

const revision = () => host.querySelector<HTMLElement>("[data-revision-type]");
const marked = (text: string) => ({
  ...row, eventId: row.eventId.replace("step-note/", "revision-type/"),
  text, id: "00000000-0000-4000-8000-000000000003",
});

it("offers no default, keeps an open note separate and requires another click after a competing selection", async () => {
  await render(1);
  expect(stepNotes.list).toHaveBeenCalledExactlyOnceWith("work", "withRevisionTypes");
  await click(t.change);
  await click(r.title(1));
  const select = revision()!.querySelector("select")!;
  expect(select.value).toBe("");
  expect(revision()?.textContent).toContain(r.notice);
  expect([...select.options].map(o => o.textContent)).toEqual([
    r.choose, "Sitna dorada", "Preformulacija", "Promjena smisla dijela rada", "Promjena smisla cijelog rada",
  ]);
  act(() => {
    select.value = "Preformulacija";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await render(2);
  expect(revision()?.querySelector("select")).toBeNull();
  await render(1);
  expect(revision()?.querySelector("select")?.value).toBe("Preformulacija");
  const other = marked("Sitna dorada");
  vi.mocked(stepNotes.send).mockResolvedValueOnce({ kind: "changed" });
  vi.mocked(stepNotes.list).mockResolvedValue({ kind: "ok", rows: [row, other] });
  await click(r.save);
  expect(stepNotes.send).toHaveBeenCalledExactlyOnceWith("work", {
    eventId: other.eventId, text: "Preformulacija", supersedes: null, context: "other",
  });
  expect(revision()?.textContent).toContain(r.conflict);
  await click(r.show(1));
  expect(revision()?.querySelector("p")?.textContent).toBe(other.text);
  await click(r.save);
  expect(stepNotes.send).toHaveBeenLastCalledWith("work", expect.objectContaining({ supersedes: other.id }));
  expect(host.querySelector("textarea")?.value).toBe(row.text);
  await click(t.save);
  expect(stepNotes.send).toHaveBeenLastCalledWith("work", expect.objectContaining({ eventId: row.eventId, supersedes: row.id }));
});

it.each([true, false])("reveals saved statements separately and only for this step and work (owner %s)", async own => {
  const choice = marked("Preformulacija");
  vi.mocked(stepNotes.list).mockResolvedValue({ kind: "ok", rows: [row, choice] });
  await render(1, own);
  const button = host.querySelector("button[aria-expanded]")!;
  expect(button.getAttribute("aria-expanded")).toBe("false");
  expect(host.textContent).not.toContain(row.text);
  await click(t.show(1));
  expect(button.getAttribute("aria-expanded")).toBe("true");
  expect(host.textContent).toContain(row.text);
  expect(host.textContent).not.toContain(choice.text);
  await click(r.show(1));
  await click(t.hide(1));
  expect(host.textContent).not.toContain(row.text);
  expect(host.textContent).toContain(choice.text);
  await click(t.show(1));
  await render(2, own);
  await render(1, own);
  expect(host.textContent).not.toContain(row.text);
  expect(host.textContent).not.toContain(choice.text);
  expect(stepNotes.list).toHaveBeenCalledTimes(1);
  await click(t.show(1));
  await render(1, own, false, "another");
  expect(host.textContent).not.toContain(row.text);
  active = false;
  await click(t.show(1));
  expect(host.textContent).not.toContain(row.text);
  expect(stepNotes.send).not.toHaveBeenCalled();
});

it("requires a fresh read and a new disclosure when the grant changes at the same step", async () => {
  await render(1, false);
  await click(t.show(1));
  expect(host.textContent).toContain(row.text);
  active = false;
  const newer = { ...row, id: "00000000-0000-4000-8000-000000000022", text: "Nova verzija" };
  let finish!: () => void;
  vi.mocked(stepNotes.list).mockImplementationOnce(() => new Promise(resolve => {
    finish = () => resolve({ kind: "ok", rows: [newer] });
  }));
  await act(async () => root.render(h(StepAccess.Provider, { value: { documentId: "work", own: false, current: () => true } },
    h(StepNotes, { record, stepOf, pinned: false, children: h(StepExplanation, { step: 1 }) }))));
  expect(host.textContent).toBe(t.loading);
  expect(host.querySelector("button")).toBeNull();
  await act(async () => finish());
  expect(host.textContent).not.toContain(newer.text);
  await click(t.show(1));
  expect(host.textContent).toContain(newer.text);
  expect(host.textContent).not.toContain(row.text);
  expect(stepNotes.send).not.toHaveBeenCalled();
});

it("shows a student's correction history to readers without assigning authorship or offering writes", async () => {
  const prior = marked("Promjena smisla dijela rada");
  const latest = { ...prior, text: "Bez oznake", supersedes: prior.id, id: "00000000-0000-4000-8000-000000000004" };
  vi.mocked(stepNotes.list).mockResolvedValue({ kind: "ok", rows: [prior, latest] });
  await render(1, false);
  expect(revision()?.textContent).not.toContain(latest.text);
  expect(revision()?.textContent).not.toContain(prior.text);
  await click(r.show(1));
  expect(revision()?.textContent).toContain(r.when);
  expect(revision()?.querySelector("p")?.textContent).toBe(latest.text);
  expect(revision()?.querySelector("details p")?.textContent).toBe(prior.text);
  expect(host.querySelector("button:not([aria-expanded]),select")).toBeNull();
  await render(1, true, true);
  expect(revision()?.textContent).not.toContain(latest.text);
  expect(host.querySelector("button:not([aria-expanded]),select")).toBeNull();
  await render(2, false);
  expect(revision()).toBeNull();
});

it("does not display an arbitrary string as the student's choice", async () => {
  vi.mocked(stepNotes.list).mockResolvedValue({ kind: "ok", rows: [marked("Nepoznati tekst")] });
  await render(1, false);
  await click(r.show(1));
  expect(revision()?.textContent).toContain(r.unknown);
  expect(host.textContent).not.toContain("Nepoznati tekst");
});

it("exposes saved first steps only under the current grant and never a draft", async () => {
  function Status() {
    const explained = useSavedExplanations();
    return h("output", null, explained ? [1, 2].filter(explained).join(",") : "unavailable");
  }
  const check = () => act(async () => root.render(h(StepAccess.Provider, { value: { documentId: "work", own: true, current } },
    h(StepNotes, { record, stepOf: n => n * 2 - 1, pinned: false, children: h("div", null, h(Status), h(StepExplanation, { step: 2 })) }))));
  await check();
  expect(host.querySelector("output")!.textContent).toBe("1");
  await click(t.title(2));
  const area = host.querySelector("textarea")!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, "Nacrt");
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(area.value).toBe("Nacrt");
  expect(host.querySelector("output")!.textContent).toBe("1");
  active = false;
  await check();
  expect(host.querySelector("output")!.textContent).toBe("unavailable");
  expect(host.querySelector("textarea")).toBeNull();
  expect(stepNotes.send).not.toHaveBeenCalled();
});
