// @vitest-environment jsdom
// OC-9, OC-45: both switches are off until the teacher turns them on; the account is never a grade. Invented data only.
import { act, createElement as h, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HostContext, type HostValue } from "../../context";
import AssignmentPointsRule from "./AssignmentPointsRule";
import { deductionLine, pointsRuleHr } from "./messages.hr";
import { MARKS_SAVED, type Call } from "./port";
import { WorkPoints } from "./WorkPoints";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const HOST = { base: "/aplikacija", page: { path: "/nastavnik/moji-kolegiji" }, role: "teacher" } as unknown as HostValue;
const s = pointsRuleHr.settings;
const ok = (body: unknown) => ({ ok: true, status: 200, body });
const no = (status: number) => ({ ok: false, status, code: "x" });
const off = { sumPoints: false, lateDeduction: null, lateDeductionSetAt: null };

let root: Root | undefined;
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

async function mount(element: ReactElement) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(h(HostContext.Provider, { value: HOST }, element)); });
  return host;
}

describe("the two switches of an assignment", () => {
  const card = async (answer: (id: string, input: { body?: unknown }) => unknown) => {
    const client = vi.fn(async (id: string, input: { body?: unknown }) => answer(id, input));
    const host = await mount(h(AssignmentPointsRule, { assignmentId: "a1", client: client as unknown as Call }));
    return { host, client };
  };
  const boxes = (host: HTMLElement) => [...host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
  const save = async (host: HTMLElement) => { await act(async () => { [...host.querySelectorAll("button")].find((b) => b.textContent === s.save)!.click(); }); };
  const type = async (input: HTMLInputElement, value: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };

  it("shows both off as the server has them, and nothing on a server without the route", async () => {
    const { host } = await card(() => ok(off));
    expect(boxes(host).map((b) => b.checked)).toEqual([false, false]);
    expect(host.querySelector('input[inputmode="numeric"]')).toBeNull();
    act(() => root?.unmount());
    expect((await card(() => no(404))).host.textContent).toBe("");
  });

  it("does not send numbers that do not fit, then saves what the teacher set", async () => {
    const { host, client } = await card((id, i) => ok(id.endsWith(".get") ? off : { ...(i.body as object), lateDeductionSetAt: null }));
    await act(async () => { boxes(host)[1]!.click(); });
    await save(host);
    expect(client).toHaveBeenCalledTimes(1);
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(s.invalid);
    await type(host.querySelector<HTMLInputElement>('input[inputmode="numeric"]')!, "10");
    await save(host);
    expect(client).toHaveBeenLastCalledWith("teacher.assignment-points-rule.put", {
      params: { assignmentId: "a1" }, query: undefined, body: { sumPoints: false, lateDeduction: { kind: "per_day", percent: 10 } },
    });
    expect(host.querySelector('[role="status"]')?.textContent).toBe(s.saved);
  });

  it("says a refused save and keeps what was typed", async () => {
    const { host } = await card((id) => (id.endsWith(".get") ? ok(off) : no(422)));
    await act(async () => { boxes(host)[0]!.click(); });
    await save(host);
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(s.failed);
    expect(boxes(host)[0]!.checked).toBe(true);
  });
});

describe("the account beside the grade", () => {
  const rule = { deduction: { kind: "per_day", percent: 10 }, setAt: "2026-10-01T08:00:00.000Z" };
  const row = { submissionId: "s1", attempt: 2, requestedAt: "2026-11-03T08:00:00.000Z", dueAt: "2026-11-01T08:00:00.000Z", lateBySeconds: 172800, rule, proposal: { percent: 20, points: 3, pointsAfter: 12 } };
  const sum = { rubricVersion: 1, points: 15, max: 20, missing: ["c3"], unscored: [] };
  const show = async (call: ReturnType<typeof vi.fn>) => mount(h(WorkPoints, { documentId: "d1", call: call as unknown as Call }));

  it("shows the sum, the late calculation and that the teacher writes the grade", async () => {
    const host = await show(vi.fn(async () => ok({ sum, late: { withheld: false, submissions: [row] } })));
    const t = pointsRuleHr.account;
    expect([...host.querySelectorAll("p")].map((p) => p.textContent)).toEqual([
      t.sum(15, 20), t.missing(1), `${t.late(2, 172800)} ${deductionLine({ kind: "per_day", percent: 10 })} ${t.proposal(20)} ${t.after(3, 12)}`, t.yours,
    ]);
    expect(host.querySelector("input")).toBeNull();
  });

  it("stays empty when both are off, without a proposal, and on a server without the route", async () => {
    const quiet = [ok({ sum: null, late: { withheld: false, submissions: [{ ...row, rule: null, proposal: null }] } }), ok({ sum: null, late: { withheld: true } }), no(404)];
    for (const answer of quiet) {
      expect((await show(vi.fn(async () => answer))).textContent).toBe("");
      act(() => root?.unmount());
    }
  });

  it("reads the sum again after level marks are saved", async () => {
    let points = 5;
    const host = await show(vi.fn(async () => ok({ sum: { ...sum, points }, late: { withheld: true } })));
    points = 15;
    await act(async () => { window.dispatchEvent(new Event(MARKS_SAVED)); });
    expect(host.textContent).toContain(pointsRuleHr.account.sum(15, 20));
  });
});
