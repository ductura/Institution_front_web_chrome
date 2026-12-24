// @vitest-environment jsdom
// ARH-S8c: the rows of anonymous grading over a stand-in client. Nothing changes before the server's answer.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import GradingSwitch from "./GradingSwitch";
import { anonymousGradingMessages as t } from "./messages.hr";
import type { GradingCall } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type State = "off" | "hidden" | "revealed";
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

/** A server that holds one state; `write` is what the next write answers and what it leaves behind. */
function server(start: State | number, ungradedCount = 0, worksStarted = false) {
  const s = { state: start, ungradedCount, write: { status: 200, leaves: start as State | number }, sent: [] as unknown[][] };
  const call = (async (id: string, input: { body?: unknown }) => {
    if (id === "teacher.anonymous-grading-second.get") {
      return typeof s.state === "number" ? { ok: false, status: s.state, code: "x" }
        : { ok: true, status: 200, body: { state: s.state, changedAt: null, changedByName: null, ungradedCount: s.ungradedCount, worksStarted } };
    }
    s.sent.push([id, input.body]);
    s.state = s.write.leaves;
    return s.write.status === 200 ? { ok: true, status: 200, body: { changed: true } } : { ok: false, status: s.write.status, code: "x" };
  }) as unknown as GradingCall;
  return { s, call };
}

async function show(call: GradingCall, submitted: boolean | null = true) {
  const onChanged = vi.fn();
  const onSignedOut = vi.fn();
  const el = document.body.appendChild(document.createElement("div"));
  root = createRoot(el);
  await act(async () => { root!.render(<GradingSwitch call={call} assignmentId="a-1" submitted={submitted} onChanged={onChanged} onSignedOut={onSignedOut} />); });
  const names = () => [...el.querySelectorAll("button")].map((b) => b.textContent);
  const press = async (label: string) => {
    const button = [...el.querySelectorAll("button")].find((b) => b.textContent === label);
    if (button === undefined) throw new Error(`no button ${label}`);
    await act(async () => { button.click(); });
  };
  return { el, names, press, onChanged, onSignedOut };
}

describe("anonymous grading of an assignment", () => {
  it("is offered before the first submission, and once a work is submitted the rows say why it is not", async () => {
    const open = await show(server("off").call, false);
    expect(open.el.textContent).toContain(t.state.off);
    expect(open.el.textContent).not.toContain(t.tooLate);
    expect(open.names()).toEqual([t.actions.enable]);
    act(() => root?.unmount());
    const late = await show(server("off").call, true);
    expect(late.el.textContent).toContain(t.state.off);
    expect(late.el.textContent).toContain(t.tooLate);
    expect(late.names()).toEqual([]);
  });

  it("offers nothing and claims nothing until the submissions are read", async () => {
    const { el, names } = await show(server("off").call, null);
    expect(el.textContent).toContain(t.state.off);
    expect(el.textContent).not.toContain(t.tooLate);
    expect(names()).toEqual([]);
  });

  it("says before turning on that works already begun were shown with a name, and only then", async () => {
    const begun = await show(server("off", 0, true).call, false);
    expect(begun.el.textContent).not.toContain(t.worksStarted);
    await begun.press(t.actions.enable);
    expect(begun.el.textContent).toContain(t.worksStarted);
    act(() => root?.unmount());
    const fresh = await show(server("off").call, false);
    await fresh.press(t.actions.enable);
    expect(fresh.el.textContent).toContain(t.confirm.enable[0]);
    expect(fresh.el.textContent).not.toContain(t.worksStarted);
  });

  it("a submission that came in the meantime keeps the names shown and says why", async () => {
    const { s, call } = server("off");
    s.write = { status: 409, leaves: "off" };
    const { el, press, onChanged } = await show(call, false);
    await press(t.actions.enable);
    await press(t.actions.enable);
    expect(el.querySelector('[role="alert"]')!.textContent).toBe(t.conflict.enable);
    // The page reads its list again, and then the rows say why it is not offered.
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(el.textContent).toContain(t.state.off);
  });

  it("an unknown assignment has no rows; an unread state says so", async () => {
    expect((await show(server(404).call)).el.textContent).toBe("");
    act(() => root?.unmount());
    expect((await show(server(503).call)).el.textContent).toContain(t.unavailable);
  });

  it("warns before turning on, and sends nothing until confirmed", async () => {
    const { s, call } = server("off");
    const { el, press, onChanged } = await show(call, false);
    await press(t.actions.enable);
    for (const line of [...t.confirm.enable, t.freeText, t.untilReveal]) expect(el.textContent).toContain(line);
    expect(document.activeElement?.textContent).toBe(t.actions.cancel);
    expect(s.sent).toEqual([]);
    await press(t.actions.cancel);
    expect(document.activeElement?.textContent).toBe(t.title);
    expect(s.sent).toEqual([]);
    s.write = { status: 200, leaves: "hidden" };
    await press(t.actions.enable);
    await press(t.actions.enable);
    expect(s.sent).toEqual([["teacher.anonymous-grading.put", { enabled: true }]]);
    expect(el.textContent).toContain(t.state.hidden);
    expect(el.querySelector('[role="status"]')!.textContent).toBe(t.done.enable);
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it("offers the names only once every submitted work has a published grade", async () => {
    const waiting = await show(server("hidden", 2).call);
    expect(waiting.el.textContent).toContain(t.waiting(2));
    expect(waiting.names()).toEqual([t.actions.disable]);
    act(() => root?.unmount());
    const { s, call } = server("hidden");
    const { el, names, press, onChanged } = await show(call);
    expect(names()).toEqual([t.actions.reveal, t.actions.disable]);
    s.write = { status: 200, leaves: "revealed" };
    await press(t.actions.reveal);
    expect(el.textContent).toContain(t.confirm.reveal[0]);
    await press(t.actions.reveal);
    expect(s.sent).toEqual([["teacher.anonymous-grading.reveal.post", undefined]]);
    expect(el.textContent).toContain(t.state.revealed);
    expect(names()).toEqual([]);
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it.each([
    [409, t.conflict.disable, 0],
    [404, t.notHolder, 0],
    [503, t.unknown, 1],
  ])("a %i to turning off keeps the server's state and says why", async (status, message, reloads) => {
    const { s, call } = server("hidden", 1);
    s.write = { status, leaves: "hidden" };
    const { el, press, onChanged } = await show(call);
    await press(t.actions.disable);
    await press(t.actions.disable);
    expect(el.querySelector('[role="alert"]')!.textContent).toBe(message);
    expect(el.textContent).toContain(t.state.hidden);
    expect(onChanged).toHaveBeenCalledTimes(reloads);
  });

  it("two open tabs: the second one shows what the first one did, reads the page again and does not warn", async () => {
    const { s, call } = server("hidden");
    const first = await show(call);
    const firstRoot = root;
    const second = await show(call);
    s.write = { status: 200, leaves: "revealed" };
    await first.press(t.actions.reveal);
    await first.press(t.actions.reveal);
    s.write = { status: 409, leaves: "revealed" };
    await second.press(t.actions.disable);
    await second.press(t.actions.disable);
    expect(second.el.querySelector('[role="alert"]')).toBeNull();
    expect(second.el.querySelector('[role="status"]')!.textContent).toBe("");
    expect(second.el.textContent).toContain(t.state.revealed);
    expect(second.names()).toEqual([]);
    expect(second.onChanged).toHaveBeenCalledTimes(1);
    act(() => firstRoot?.unmount());
  });

  it("an ended session is handed back", async () => {
    const { s, call } = server("hidden", 1);
    s.write = { status: 401, leaves: "hidden" };
    const { press, onChanged, onSignedOut } = await show(call);
    await press(t.actions.disable);
    await press(t.actions.disable);
    expect(onSignedOut).toHaveBeenCalledTimes(1);
    expect(onChanged).not.toHaveBeenCalled();
  });
});
