// @vitest-environment jsdom
// The teacher's work page shows the same deadlines in "Etape" and in "Međurokovi": a deadline saved in one is shown in
// the other, and what is typed in an open dialog stays. One stand-in server for both. Invented works only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { StagesCard } from "../../../../../../src/components/editor/mentor/milestones/StagesCard";
import * as stagesApi from "../../../../../../src/components/editor/mentor/milestones/stages-api";
import { stagesHr } from "../../../../../../src/components/editor/mentor/milestones/stages-messages.hr";
import { WorkMilestones } from "./WorkMilestones";
import type { Call } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("../../../../../../src/components/editor/mentor/milestones/stages-api", () => ({
  readStages: vi.fn(), renameStage: vi.fn(), deleteStage: vi.fn(), approveStage: vi.fn(), requestStageRevision: vi.fn(),
}));

const ID1 = "6f1d3c52-8c1a-4b7e-9d2f-0a1b2c3d4e5f";
const ID2 = "7a2e4d63-9d2b-4c8f-8e3a-1b2c3d4e5f60";
type Row = { id: string; title: string; dueAt: string; state: string };
type Input = { params: { documentId: string; milestoneId?: string }; body?: { dueAt?: string } };

let rows: Row[];
let status: number;
/** Reads wait here while `held` is an array, so a test decides when an answer arrives. */
let held: Array<() => void> | null;
const answered = async <T,>(make: () => T): Promise<T> => {
  const body = make();
  if (held) await new Promise<void>((go) => { held!.push(go); });
  return body;
};
const full = (row: Row) => ({
  description: "", everSubmitted: row.state === "submitted", submittedRevisionId: null, submittedAt: null, revisionComment: null,
  revisionDueAt: null, revisionRequestedAt: null, approvedAt: null, approvalMessage: null, ...row,
});
const list = () => (status === 200 ? { ok: true, status, body: { milestones: rows.map(full) } } : { ok: false, status, code: "x" });
const patch = (id: string, body: object) => {
  rows = rows.map((row) => (row.id === id ? { ...row, ...body } : row));
  return { ok: true, status: 200, body: full(rows.find((row) => row.id === id)!) };
};

const call = vi.fn(async (id: string, { params, body }: Input) => {
  if (id === "teacher.work.get") return { ok: true, status: 200, body: { documentId: params.documentId, assignmentId: "a1" } };
  if (id === "work.milestone-versions.get") return { ok: true, status: 200, body: { versions: [] } };
  if (id === "work.milestones.get") return answered(list);
  if (id === "work.milestone-states.get") return list();
  if (id === "work.milestones.patch") return patch(params.milestoneId!, body!);
  throw new Error(id);
});

describe("Etape and Međurokovi on one page", () => {
  let root: Root;
  let stages: HTMLElement;
  let milestones: HTMLElement;
  const settle = async () => { for (let i = 0; i < 14; i += 1) await act(async () => { await Promise.resolve(); }); };
  const release = async () => { const waiting = held ?? []; held = null; waiting.forEach((go) => go()); await settle(); };

  beforeEach(async () => {
    HTMLDialogElement.prototype.showModal ||= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close ||= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
    rows = [
      { id: ID1, title: "Nacrt rada", dueAt: "2099-12-10T22:59:00.000Z", state: "not_submitted" },
      { id: ID2, title: "Literatura", dueAt: "2099-11-05T22:59:00.000Z", state: "not_submitted" },
    ];
    status = 200;
    held = null;
    call.mockClear();
    vi.mocked(stagesApi.readStages).mockImplementation((() => answered(list)) as never);
    vi.mocked(stagesApi.renameStage).mockReset().mockImplementation((async (_work: string, id: string, body: object) => patch(id, body)) as never);
    vi.mocked(stagesApi.deleteStage).mockImplementation((async (_work: string, id: string) => {
      rows = rows.filter((row) => row.id !== id);
      return { ok: true, status: 204, body: undefined };
    }) as never);
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    const current = () => true;
    const onSessionEnd = () => {};
    act(() => root.render([
      h("div", { key: "a", id: "etape" }, h(StagesCard, { mentor: true, documentId: "w1", current, onSessionEnd })),
      h("div", { key: "b", id: "medurokovi" }, h(WorkMilestones, { documentId: "w1", call: call as unknown as Call })),
    ]));
    await settle();
    stages = document.getElementById("etape")!;
    milestones = document.getElementById("medurokovi")!;
  });
  afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; });

  const click = async (within: HTMLElement, label: string, index = 0) => {
    const button = [...within.querySelectorAll("button")].filter((b) => b.textContent === label)[index]!;
    await act(async () => { button.click(); });
    await settle();
  };
  const type = async (input: HTMLInputElement, value: string, leave = true) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      if (leave) input.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    });
  };
  /** The two fields of the first stage in "Uredi etape": title, deadline. */
  const stageFields = () => [...stages.querySelectorAll<HTMLInputElement>("tbody tr:first-child input")];
  const day = () => milestones.querySelector<HTMLInputElement>('dialog input[type="text"]')!;
  const saveInStages = async (due: string) => {
    await click(stages, stagesHr.edit);
    await type(stageFields()[1]!, due);
    await click(stages, stagesHr.save);
    await click(stages, stagesHr.close);
  };
  const saveInMilestones = async (due: string) => {
    await click(milestones, "Promijeni rok za ovaj rad");
    await type(day(), due);
    await click(milestones, "Spremi rok");
  };

  it("a deadline saved in Etape is shown in Međurokovi", async () => {
    expect(milestones.textContent).toContain("Rok: 10. 12. 2099.");
    await saveInStages("1. 12. 2099. 15:30");
    expect(stages.textContent).toContain("1. prosinca 2099. u 15:30");
    expect(milestones.textContent).toContain("Rok: 1. 12. 2099.");
    expect(milestones.textContent).not.toContain("10. 12. 2099.");
  });

  it("a deadline saved in Međurokovi is shown in Etape", async () => {
    expect(stages.textContent).toContain("10. prosinca 2099.");
    await saveInMilestones("20. 12. 2099.");
    expect(milestones.textContent).toContain("Rok: 20. 12. 2099.");
    expect(stages.textContent).toContain("20. prosinca 2099. u 23:59");
    expect(stages.textContent).not.toContain("10. prosinca 2099.");
  });

  it("a stage deleted in Etape leaves Međurokovi too", async () => {
    await click(stages, stagesHr.edit);
    await click(stages, stagesHr.remove);
    await click(stages, stagesHr.deleteConfirm, 2); // after the two row buttons of the same name
    expect(milestones.textContent).not.toContain("Nacrt rada");
    expect(milestones.textContent).toContain("Literatura");
  });

  it("Etape in the middle of an edit: the typed title stays, the untouched deadline follows and the old one is not sent", async () => {
    held = [];
    await saveInMilestones("20. 12. 2099.");
    await click(stages, stagesHr.edit);
    await type(stageFields()[0]!, "Prvi nacrt");
    expect(stageFields()[1]!.value).toContain("10");
    await release();
    expect(stageFields()[0]!.value).toBe("Prvi nacrt");
    expect(stages.textContent).toContain("20. prosinca 2099.");
    await click(stages, stagesHr.save);
    expect(vi.mocked(stagesApi.renameStage).mock.calls.map((c) => c[2])).toEqual([{ title: "Prvi nacrt" }]);
    expect(rows[0]!.dueAt).toBe("2099-12-20T22:59:00.000Z");
  });

  it("Etape in the middle of an edit: a typed deadline stays and is the one sent", async () => {
    held = [];
    await saveInMilestones("20. 12. 2099.");
    await click(stages, stagesHr.edit);
    await type(stageFields()[1]!, "2. 12. 2099. 10:00");
    const typed = stageFields()[1]!.value;
    await release();
    expect(stageFields()[1]!.value).toBe(typed);
    await click(stages, stagesHr.save);
    expect(vi.mocked(stagesApi.renameStage).mock.calls.map((c) => c[2])).toEqual([{ dueAt: "2099-12-02T09:00:00.000Z" }]);
  });

  it("Međurokovi in the middle of an edit: the dialog and what is typed stay, also before the field is left", async () => {
    held = [];
    await saveInStages("1. 12. 2099. 15:30");
    await click(milestones, "Promijeni rok za ovaj rad");
    await type(day(), "24. 12. 20", false);
    await release();
    expect(day().value).toBe("24. 12. 20");
    expect(milestones.textContent).toContain("Rok: 1. 12. 2099.");
    await type(day(), "24. 12. 2099.");
    await click(milestones, "Spremi rok");
    expect(rows[0]!.dueAt).toBe("2099-12-24T22:59:00.000Z");
  });

  it("Međurokovi in the middle of an edit: a day nobody touched follows the new deadline and keeps the focus", async () => {
    held = [];
    await saveInStages("1. 12. 2099. 15:30");
    await click(milestones, "Promijeni rok za ovaj rad");
    expect(day().value).toBe("10. 12. 2099.");
    act(() => day().focus());
    await release();
    expect(day().value).toBe("1. 12. 2099.");
    expect(document.activeElement).toBe(day());
  });

  it("a failed read behind the scenes keeps both lists and shows no error", async () => {
    await click(milestones, "Promijeni rok za ovaj rad");
    await type(day(), "20. 12. 2099.");
    status = 500;
    await click(milestones, "Spremi rok");
    expect(milestones.textContent).toContain("Rok: 20. 12. 2099.");
    expect(stages.textContent).toContain("Nacrt rada");
    expect(document.querySelector("[role=alert]")).toBeNull();
    expect([...stages.querySelectorAll("button")].some((b) => b.textContent === stagesHr.edit)).toBe(true);
  });

  it("an older read that arrives last does not bring the old deadline back", async () => {
    held = [];
    await saveInMilestones("20. 12. 2099.");
    const first = held;
    held = [];
    await saveInMilestones("22. 12. 2099.");
    await release();
    first.forEach((go) => go());
    await settle();
    expect(stages.textContent).toContain("22. prosinca 2099.");
    expect(milestones.textContent).toContain("Rok: 22. 12. 2099.");
  });
});
