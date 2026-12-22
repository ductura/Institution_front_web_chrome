// @vitest-environment jsdom
// OPER-PREKIDAC as it runs in the browser: react-dom/client over an invented source (contract vectors only).
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { APP_SWITCH, barFor, NO_ACCESS, PAGES, resolve, type Page } from "../../../routes";
import { HostContext } from "../../context";
import AppSwitchPage from "./AppSwitchPage";
import { bodyOf } from "./fixtures";
import { appSwitchMessages as t } from "./messages.hr";
import type { SwitchAnswer, SwitchData, SwitchRead, SwitchRequest, SwitchSource } from "./read";
import { applyChange } from "./view";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });

const LOG = () => bodyOf("ops.app-state.get", "log") as SwitchData;
const EMPTY = () => bodyOf("ops.app-state.get", "empty-log") as SwitchData;
const STOPPED = () => (bodyOf("ops.app-state.put", "stop") as { change: SwitchData["changes"][number] }).change;

/** A source answering the reads in turn (the last repeats) and the flips with `flips`; it records every flip. */
function source(reads: SwitchRead[], flips: SwitchAnswer[] = []) {
  const asked: SwitchRequest[] = [];
  let r = 0;
  let f = 0;
  const value: SwitchSource = {
    read: vi.fn(async () => reads[Math.min(r++, reads.length - 1)]!),
    flip: vi.fn(async (request: SwitchRequest): Promise<SwitchAnswer> => { asked.push(request); return flips[Math.min(f++, flips.length - 1)] ?? { kind: "unconfirmed" }; }),
  };
  return { value, asked };
}

async function mount(from: SwitchSource) {
  const page = PAGES.find((p) => p.path === APP_SWITCH) as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: null, institution: null } }, createElement(AppSwitchPage, { source: from })));
  });
  await settle();
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null; host = null;
});

const text = () => host!.textContent ?? "";
const buttonNamed = (label: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent?.trim() === label);
const dialog = () => host!.querySelector("dialog");
/** The dialog's confirming button: the last of its actions (its busy label makes its text not a plain match). */
const confirmButton = () => [...dialog()!.querySelectorAll("button")].at(-1);
const area = (e2: string) => host!.querySelector<HTMLTextAreaElement>(`[data-e2="${e2}"]`)!;
const click = async (element: HTMLElement | undefined) => { await act(async () => { element!.click(); }); await settle(); };
const type = async (element: HTMLTextAreaElement, value: string) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const audit = async () => {
  const r = await axe.run(host!, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
  expect(r.violations.map((v) => v.id)).toEqual([]);
};

describe("Prekidač aplikacije (OPER-PREKIDAC)", () => {
  it("opens for the operator alone: not the faculty's administrator, a teacher, a student or an account without a kind", () => {
    expect(resolve(APP_SWITCH, null, ["operator"])).toMatchObject({ kind: "page", page: { path: APP_SWITCH, current: APP_SWITCH } });
    expect(resolve(APP_SWITCH, "teacher", ["teacher", "operator"])).toMatchObject({ kind: "page", page: { path: APP_SWITCH } });
    for (const [role, accounts] of [["admin", ["institution_admin"]], ["teacher", ["teacher"]], ["student", ["student"]], [null, ["network_engineer"]], [null, ["app_admin"]], [null, []]] as const) {
      expect(resolve(APP_SWITCH, role, accounts)).toEqual({ kind: "redirect", to: NO_ACCESS });
    }
    expect(barFor(APP_SWITCH, null, ["operator"])).toBe("operator");
  });

  it("shows the state in words, the users' message and the changes newest first", async () => {
    const data = LOG();
    await mount(source([{ kind: "ready", data }]).value);
    expect(host!.querySelector('[data-e2="app-switch-state"]')?.getAttribute("data-state")).toBe("stopped");
    expect(text()).toContain(t.states.stopped);
    expect(text()).toContain(data.current.message!);
    for (const change of data.changes) expect(text()).toContain(change.reason);
    expect(buttonNamed(t.actions.start)).toBeDefined();
    expect(buttonNamed(t.actions.stop)).toBeUndefined();
    await audit();
  });

  it("refuses an empty reason before the server is asked, then stops with the trimmed reason and message and reads again", async () => {
    const from = source([{ kind: "ready", data: EMPTY() }, { kind: "ready", data: LOG() }], [{ kind: "confirmed", change: STOPPED() }]);
    await mount(from.value);
    expect(text()).toContain(t.never);
    await click(buttonNamed(t.actions.stop));
    expect(dialog()?.textContent).toContain(t.dialog.stopTitle);
    expect(confirmButton()?.textContent).toContain(t.actions.stop);
    await audit();
    // Blank is no reason: nothing is sent.
    await type(area("app-switch-reason"), "   ");
    await click(confirmButton());
    expect(dialog()?.textContent).toContain(t.invalid.reasonMissing);
    expect(from.asked).toEqual([]);
    await type(area("app-switch-reason"), "  Planirana nadogradnja baze. ");
    await type(area("app-switch-message"), " Nadogradnja sustava, vraćamo se u 18:00.");
    await click(confirmButton());
    expect(from.asked).toEqual([{ state: "stopped", reason: "Planirana nadogradnja baze.", message: "Nadogradnja sustava, vraćamo se u 18:00." }]);
    expect(dialog()).toBeNull();
    expect(text()).toContain(t.saved.stopped);
    // Read again after the answer: the page shows what the server keeps.
    expect(from.value.read).toHaveBeenCalledTimes(2);
    expect(host!.querySelector('[data-e2="app-switch-state"]')?.getAttribute("data-state")).toBe("stopped");
  });

  it("starts without a message field and keeps the dialog open with the refusal; nothing reads as done", async () => {
    const from = source([{ kind: "ready", data: LOG() }], [{ kind: "refused", reason: "conflict" }, { kind: "unconfirmed" }]);
    await mount(from.value);
    await click(buttonNamed(t.actions.start));
    expect(dialog()?.textContent).toContain(t.dialog.startTitle);
    expect(host!.querySelector('[data-e2="app-switch-message"]')).toBeNull();
    await type(area("app-switch-reason"), "Nadogradnja gotova.");
    expect(confirmButton()?.textContent).toContain(t.actions.start);
    await click(confirmButton());
    expect(from.asked).toEqual([{ state: "running", reason: "Nadogradnja gotova.", message: null }]);
    expect(dialog()?.querySelector('[role="alert"]')?.textContent).toBe(t.refused.conflict);
    await click(confirmButton());
    expect(dialog()?.querySelector('[role="alert"]')?.textContent).toBe(t.unconfirmed);
    expect(text()).not.toContain(t.saved.running);
  });

  it("shows a confirmed stop even when the read after it fails, and says the view may be old with a read again", async () => {
    const from = source([{ kind: "ready", data: EMPTY() }, { kind: "unavailable" }, { kind: "ready", data: LOG() }], [{ kind: "confirmed", change: STOPPED() }]);
    await mount(from.value);
    await click(buttonNamed(t.actions.stop));
    await type(area("app-switch-reason"), "Planirana nadogradnja baze.");
    await click(confirmButton());
    // The confirmed change is shown: stopped, its reason in the list, and the way to start again.
    expect(host!.querySelector('[data-e2="app-switch-state"]')?.getAttribute("data-state")).toBe("stopped");
    expect(text()).toContain(STOPPED().reason);
    expect(buttonNamed(t.actions.start)).toBeDefined();
    expect(text()).toContain(t.stale);
    await click(buttonNamed(t.reread));
    expect(from.value.read).toHaveBeenCalledTimes(3);
    expect(text()).not.toContain(t.stale);
  });

  it("drops a read that a later change overtook: stop, then start before the first read is back, stays running", async () => {
    const started = { ...STOPPED(), changeId: STOPPED().changeId + 1, state: "running" as const, message: null };
    const afterStop = applyChange(EMPTY(), STOPPED());
    const afterStart = applyChange(afterStop, started);
    // The first read answers at once; the reads after each change wait until the test lets them go.
    const pending: ((result: SwitchRead) => void)[] = [];
    let reads = 0;
    const flips: SwitchAnswer[] = [{ kind: "confirmed", change: STOPPED() }, { kind: "confirmed", change: started }];
    const from: SwitchSource = {
      read: vi.fn(() => (reads++ === 0 ? Promise.resolve<SwitchRead>({ kind: "ready", data: EMPTY() }) : new Promise<SwitchRead>((done) => { pending.push(done); }))),
      flip: vi.fn(async () => flips.shift()!),
    };
    await mount(from);
    await click(buttonNamed(t.actions.stop));
    await type(area("app-switch-reason"), "Planirana nadogradnja baze.");
    await click(confirmButton());
    await click(buttonNamed(t.actions.start));
    await type(area("app-switch-reason"), "Nadogradnja gotova.");
    await click(confirmButton());
    expect(pending).toHaveLength(2);
    // The newer read comes back first, the older one after it: the older one must not win.
    await act(async () => { pending[1]!({ kind: "ready", data: afterStart }); });
    await settle();
    await act(async () => { pending[0]!({ kind: "ready", data: afterStop }); });
    await settle();
    expect(host!.querySelector('[data-e2="app-switch-state"]')?.getAttribute("data-state")).toBe("running");
    expect(buttonNamed(t.actions.stop)).toBeDefined();
    expect(text()).not.toContain(t.stale);
    // An overtaken read that fails does not call the view old either.
    flips.push({ kind: "confirmed", change: STOPPED() }, { kind: "confirmed", change: started });
    await click(buttonNamed(t.actions.stop));
    await type(area("app-switch-reason"), "Druga nadogradnja.");
    await click(confirmButton());
    await click(buttonNamed(t.actions.start));
    await type(area("app-switch-reason"), "Druga nadogradnja gotova.");
    await click(confirmButton());
    expect(pending).toHaveLength(4);
    await act(async () => { pending[3]!({ kind: "ready", data: afterStart }); });
    await act(async () => { pending[2]!({ kind: "unavailable" }); });
    await settle();
    expect(host!.querySelector('[data-e2="app-switch-state"]')?.getAttribute("data-state")).toBe("running");
    expect(text()).not.toContain(t.stale);
  });

  it("shows a refused read as refused and an unavailable one with a retry, never as a running app", async () => {
    await mount(source([{ kind: "forbidden" }]).value);
    expect(text()).toContain(t.forbidden);
    expect(buttonNamed(t.actions.stop)).toBeUndefined();
    act(() => root?.unmount());
    host?.remove();
    const from = source([{ kind: "unavailable" }, { kind: "ready", data: EMPTY() }]);
    await mount(from.value);
    expect(text()).toContain(t.unavailable);
    expect(text()).not.toContain(t.states.running);
    await click(buttonNamed(t.retry));
    expect(text()).toContain(t.states.running);
  });
});
