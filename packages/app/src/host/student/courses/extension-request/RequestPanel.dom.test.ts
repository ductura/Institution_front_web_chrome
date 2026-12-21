// @vitest-environment jsdom
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { StudentDeadlineRequest } from "../../../../../../../src/client/student-deadline-requests";
import { requestText as t } from "./messages.hr";
import RequestPanel, { type RequestPort } from "./RequestPanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Every id, date and word below is invented.
const A = "00000000-0000-4000-8000-0000000000a1";
const R = "00000000-0000-4000-8000-0000000000b1";
const NOW = Date.parse("2026-12-10T10:00:00.000Z");
const DUE = "2026-12-15T22:59:00.000Z";
const REQ: StudentDeadlineRequest = { id: R, kind: "extension", proposedAt: "2026-12-27T22:59:00.000Z", reasonId: "justified", reason: "Bolest.", state: "pending", response: null, createdAt: "2026-12-10T09:00:00.000Z", decidedAt: null };

let host: HTMLDivElement;
let root: Root;
beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); document.body.replaceChildren(); });

const port = (over: Partial<RequestPort> = {}): RequestPort => ({
  read: vi.fn(async () => ({ kind: "ready", requests: [] }) as const),
  file: vi.fn(async () => ({ kind: "nepoznato" }) as const),
  withdraw: vi.fn(async () => ({ kind: "nepoznato" }) as const),
  ...over,
});
const mount = async (p: RequestPort, kind: "extension" | "late_exception" = "extension") => {
  await act(async () => root.render(createElement(RequestPanel, { assignmentId: A, kind, dueAt: DUE, now: NOW, port: p })));
};
const button = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === name);
const click = async (name: string) => { await act(async () => button(name)!.click()); };
const type = async (el: Element, value: string) => {
  await act(async () => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  });
};
const fill = async (due: string, reason: string, reasonId = "justified") => {
  await type(document.querySelector('input[type="datetime-local"]')!, due);
  const select = document.querySelector("select");
  if (select !== null) await type(select, reasonId);
  await type(document.querySelector("textarea")!, reason);
};
const text = () => host.textContent ?? "";

describe("the request panel, every state", () => {
  it("says it is loading, never an empty state, until the read answers", async () => {
    let release!: (v: Awaited<ReturnType<RequestPort["read"]>>) => void;
    await mount(port({ read: () => new Promise((r) => { release = r; }) }));
    expect(text()).toContain(t.loading);
    expect(button(t.openExtension)).toBeUndefined();
    await act(async () => release({ kind: "ready", requests: [] }));
    expect(button(t.openExtension)).toBeDefined();
  });

  it("offers the button of the kind, and the late one on the step", async () => {
    await mount(port(), "late_exception");
    expect(button(t.openLate)).toBeDefined();
    expect(button(t.openExtension)).toBeUndefined();
  });

  it("a failed read is an alert with a retry, not 'no request'", async () => {
    const read = vi.fn().mockResolvedValueOnce({ kind: "nepoznato" }).mockResolvedValue({ kind: "ready", requests: [] });
    await mount(port({ read }));
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(t.unavailable);
    expect(button(t.openExtension)).toBeUndefined();
    await click(t.retry);
    expect(button(t.openExtension)).toBeDefined();
  });

  it("an expired session asks to sign in again", async () => {
    await mount(port({ read: async () => ({ kind: "session-expired" }) }));
    expect(text()).toContain(t.signedOut);
    expect(button(t.signIn)).toBeDefined();
  });

  it("shows a waiting request with its proposed deadline and no way to file another", async () => {
    await mount(port({ read: async () => ({ kind: "ready", requests: [REQ] }) }));
    expect(text()).toContain(t.pending);
    expect(text()).toContain("27. prosinca 2026.");
    expect(button(t.withdraw)).toBeDefined();
    expect(button(t.openExtension)).toBeUndefined();
  });

  it("shows an approval with the new deadline and the teacher's answer", async () => {
    const approved = { ...REQ, state: "approved", response: "U redu.", decidedAt: "2026-12-11T08:00:00.000Z" } as const;
    await mount(port({ read: async () => ({ kind: "ready", requests: [approved] }) }));
    expect(text()).toContain(t.approved);
    expect(text()).toContain("27. prosinca 2026.");
    expect(text()).toContain("U redu.");
    expect(button(t.withdraw)).toBeUndefined();
  });

  it("shows a decline with the answer, and allows a new request", async () => {
    const declined = { ...REQ, state: "declined", response: "Rok ostaje.", decidedAt: "2026-12-11T08:00:00.000Z" } as const;
    await mount(port({ read: async () => ({ kind: "ready", requests: [declined] }) }));
    expect(text()).toContain(t.declined);
    expect(text()).toContain("Rok ostaje.");
    expect(button(t.openExtension)).toBeDefined();
  });

  it("a waiting request of the other kind is shown under its own name and can be withdrawn (one waits at a time)", async () => {
    const p = port({ read: async () => ({ kind: "ready", requests: [REQ] }) });
    await mount(p, "late_exception");
    expect(text()).toContain(t.titleExtension);
    expect(text()).not.toContain(t.titleLate);
    expect(text()).toContain(t.pending);
    expect(button(t.openLate)).toBeUndefined();
    await click(t.withdraw);
    expect(p.withdraw).toHaveBeenCalledWith(A, R);
  });

  it("an answer to a request of the other kind stays after the deadline, under its own name, beside the new kind's opener", async () => {
    await mount(port({ read: async () => ({ kind: "ready", requests: [{ ...REQ, state: "declined", response: "Rok ostaje." }] }) }), "late_exception");
    expect(host.querySelector("section")!.getAttribute("aria-label")).toBe(t.titleExtension);
    expect(text()).toContain(t.titleExtension);
    expect(text()).toContain(t.declined);
    expect(text()).toContain("Rok ostaje.");
    expect(button(t.openLate)).toBeDefined();
    await click(t.openLate);
    expect(host.querySelector("form")!.getAttribute("aria-label")).toBe(t.titleLate);
  });

  it("an approved extension whose deadline has passed is not said as one in force", async () => {
    const past = { ...REQ, state: "approved", proposedAt: "2026-12-09T22:59:00.000Z", response: "U redu." } as const;
    await mount(port({ read: async () => ({ kind: "ready", requests: [past] }) }), "late_exception");
    expect(text()).toContain(t.approvedPassed.replace("{when}", "9. prosinca 2026. u 23:59"));
    expect(text()).not.toContain(t.approvedUntil.split("{")[0]);
    expect(host.querySelector('[data-state="approved"]')!.hasAttribute("data-passed")).toBe(true);
    expect(button(t.openLate)).toBeDefined();
  });

  it("of several answered requests the newest is shown, whichever kind it is", async () => {
    const late = { ...REQ, id: A, kind: "late_exception", state: "declined", response: "Novije.", createdAt: "2026-12-20T09:00:00.000Z" } as const;
    await mount(port({ read: async () => ({ kind: "ready", requests: [{ ...REQ, state: "approved", response: "Starije." }, late] }) }), "late_exception");
    expect(text()).toContain("Novije.");
    expect(text()).not.toContain("Starije.");
    expect(text()).toContain(t.titleLate);
  });

  it("its actions are quiet text, with the arrow only by the one that opens the form", async () => {
    await mount(port());
    expect(button(t.openExtension)!.hasAttribute("data-opens")).toBe(true);
    expect(button(t.openExtension)!.classList.contains("btn")).toBe(false);
    act(() => root.unmount());
    root = createRoot(host);
    await mount(port({ read: async () => ({ kind: "ready", requests: [REQ] }) }));
    expect(button(t.withdraw)!.hasAttribute("data-opens")).toBe(false);
    expect(button(t.withdraw)!.classList.contains("btn")).toBe(false);
  });

  it("never marks a request as suspicious or as a penalty (PRODUCT section 5)", async () => {
    await mount(port({ read: async () => ({ kind: "ready", requests: [{ ...REQ, state: "declined" }] }) }));
    await click(t.openExtension);
    expect(text().toLowerCase()).not.toMatch(/sumnj|kazn|prijevar|prekršaj|sankcij/);
  });
});

describe("the form", () => {
  it("names the polite note about medical documents and sends nothing without a reason", async () => {
    const p = port();
    await mount(p);
    await click(t.openExtension);
    expect(text()).toContain(t.medical);
    await fill("2026-12-30T12:00", "   ");
    await click(t.send);
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.needReason);
    expect(p.file).not.toHaveBeenCalled();
  });

  it("asks for the kind of reason from the closed list, and sends the one chosen (N-13)", async () => {
    const p = port();
    await mount(p);
    await click(t.openExtension);
    const options = [...document.querySelectorAll("select option")].map((o) => o.textContent);
    expect(options).toEqual([t.reasonKindPlaceholder, t.reasonKinds.justified, t.reasonKinds.technical, t.reasonKinds.agreement]);
    await fill("2026-12-30T12:00", "Prekid veze.", "");
    await click(t.send);
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.needReasonId);
    expect(p.file).not.toHaveBeenCalled();
    await fill("2026-12-30T12:00", "Prekid veze.", "technical");
    await click(t.send);
    expect(p.file).toHaveBeenCalledWith(A, expect.objectContaining({ kind: "extension", reasonId: "technical", reason: "Prekid veze." }));
  });

  it("a late submission asks for the kind of reason from the same list, and sends it", async () => {
    const p = port();
    await mount(p, "late_exception");
    await click(t.openLate);
    const options = [...document.querySelectorAll("select option")].map((o) => o.textContent);
    expect(options).toEqual([t.reasonKindPlaceholder, t.reasonKinds.justified, t.reasonKinds.technical, t.reasonKinds.agreement]);
    await fill("2026-12-30T12:00", "Bolest.");
    await click(t.send);
    expect(p.file).toHaveBeenCalledWith(A, { kind: "late_exception", proposedAt: expect.any(String), reason: "Bolest.", reasonId: "justified", requestKey: expect.any(String) });
  });

  it("reads one list of both kinds", async () => {
    const p = port();
    await mount(p, "late_exception");
    expect(p.read).toHaveBeenCalledWith(A);
  });

  it("the same data sent again after an unknown answer keeps its key, changed data get a new one", async () => {
    const file = vi.fn(async (..._sent: Parameters<RequestPort["file"]>) => ({ kind: "nepoznato" }) as const);
    await mount(port({ file }));
    await click(t.openExtension);
    await fill("2026-12-30T12:00", "Bolest.");
    await click(t.send);
    await click(t.send);
    await fill("2026-12-30T12:00", "Prekid veze.");
    await click(t.send);
    const keys = file.mock.calls.map(([, draft]) => draft.requestKey);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
  });

  it("a deadline that passed meanwhile is said as such", async () => {
    await mount(port({ file: async () => ({ kind: "greska", code: "not_open" }) }));
    await click(t.openExtension);
    await fill("2026-12-30T12:00", "Bolest.");
    await click(t.send);
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(t.notOpen);
  });

  it("refuses a date not after the deadline in force without sending", async () => {
    const p = port();
    await mount(p);
    await click(t.openExtension);
    await fill("2026-12-12T12:00", "Bolest.");
    await click(t.send);
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.dueNotLater);
    expect(p.file).not.toHaveBeenCalled();
  });

  it("says 'sent' only after the server's answer, then reads the state again", async () => {
    let answer!: (v: Awaited<ReturnType<RequestPort["file"]>>) => void;
    const read = vi.fn().mockResolvedValueOnce({ kind: "ready", requests: [] }).mockResolvedValue({ kind: "ready", requests: [REQ] });
    const p = port({ read, file: vi.fn(() => new Promise<Awaited<ReturnType<RequestPort["file"]>>>((r) => { answer = r; })) });
    const changed = vi.fn();
    await act(async () => root.render(createElement(RequestPanel, { assignmentId: A, kind: "extension", dueAt: DUE, now: NOW, port: p, onChanged: changed })));
    await click(t.openExtension);
    await fill("2026-12-30T12:00", "Bolest u obitelji.");
    await click(t.send);
    expect(text()).not.toContain(t.sent);
    expect(button(t.sending)).toBeDefined();
    await act(async () => answer({ kind: "poslano", request: REQ }));
    expect(text()).toContain(t.sent);
    expect(text()).toContain(t.pending);
    expect(read).toHaveBeenCalledTimes(2);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(p.file).toHaveBeenCalledWith(A, expect.objectContaining({ kind: "extension", reason: "Bolest u obitelji.", reasonId: "justified" }));
  });

  it("an unknown answer is not a success and offers to check the state", async () => {
    await mount(port());
    await click(t.openExtension);
    await fill("2026-12-30T12:00", "Bolest.");
    await click(t.send);
    expect(text()).not.toContain(t.sent);
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(t.unknown);
    expect(button(t.check)).toBeDefined();
  });

  it("a refused request is said as refused, and 'one already open' reads the server's state", async () => {
    const refused = port({ file: async () => ({ kind: "greska", code: "invalid" }) });
    await mount(refused);
    await click(t.openExtension);
    await fill("2026-12-30T12:00", "Bolest.");
    await click(t.send);
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(t.refused);
    act(() => root.unmount());
    root = createRoot(host);
    const read = vi.fn().mockResolvedValueOnce({ kind: "ready", requests: [] }).mockResolvedValue({ kind: "ready", requests: [REQ] });
    await mount(port({ read, file: async () => ({ kind: "greska", code: "already_open" }) }));
    await click(t.openExtension);
    await fill("2026-12-30T12:00", "Bolest.");
    await click(t.send);
    expect(text()).toContain(t.alreadyOpen);
    expect(text()).toContain(t.pending);
  });

  it("cancel closes the form without sending and returns the focus to the opener", async () => {
    const p = port();
    await mount(p);
    await click(t.openExtension);
    await click(t.cancel);
    expect(document.querySelector("form")).toBeNull();
    expect(document.activeElement).toBe(button(t.openExtension));
    expect(p.file).not.toHaveBeenCalled();
  });
});

describe("a request recorded although its answer was lost", () => {
  const send = async () => { await fill("2026-12-30T12:00", "Bolest."); await click(t.send); };
  const keysOf = (file: { mock: { calls: Parameters<RequestPort["file"]>[] } }) => file.mock.calls.map(([, draft]) => draft.requestKey);

  it("once the check shows it waiting, the doubt and the form are gone; after a withdrawal the same data get a new key", async () => {
    let requests: StudentDeadlineRequest[] = [];
    const file = vi.fn(async (..._sent: Parameters<RequestPort["file"]>) => { requests = [REQ]; return { kind: "nepoznato" } as const; });
    const withdraw = vi.fn(async () => { requests = [{ ...REQ, state: "withdrawn" }]; return { kind: "povuceno", request: requests[0]! } as const; });
    await mount(port({ read: async () => ({ kind: "ready", requests }), file, withdraw }));
    await click(t.openExtension);
    await send();
    expect(text()).toContain(t.unknown);
    await click(t.check);
    expect(text()).toContain(t.pending);
    expect(text()).not.toContain(t.unknown);
    expect(host.querySelector("form")).toBeNull();
    await click(t.withdraw);
    expect(text()).toContain(t.withdrawn);
    await click(t.openExtension);
    await send();
    const keys = keysOf(file);
    expect(keys).toHaveLength(2);
    expect(keys[1]).not.toBe(keys[0]);
  });

  it("answered before the check: the answer is shown and the same data get a new key", async () => {
    let requests: StudentDeadlineRequest[] = [];
    const file = vi.fn(async (..._sent: Parameters<RequestPort["file"]>) => { requests = [{ ...REQ, state: "declined", response: "Rok ostaje." }]; return { kind: "nepoznato" } as const; });
    await mount(port({ read: async () => ({ kind: "ready", requests }), file }));
    await click(t.openExtension);
    await send();
    await click(t.check);
    expect(text()).toContain("Rok ostaje.");
    expect(text()).not.toContain(t.unknown);
    await click(t.openExtension);
    await send();
    const keys = keysOf(file);
    expect(keys[1]).not.toBe(keys[0]);
  });

  it("not recorded: the check keeps the form, what was typed and the key, whatever older request is listed", async () => {
    const file = vi.fn(async (..._sent: Parameters<RequestPort["file"]>) => ({ kind: "nepoznato" }) as const);
    await mount(port({ read: async () => ({ kind: "ready", requests: [{ ...REQ, state: "declined" }] }), file }));
    await click(t.openExtension);
    await send();
    await click(t.check);
    expect(host.querySelector("textarea")!.value).toBe("Bolest.");
    await click(t.send);
    const keys = keysOf(file);
    expect(keys[1]).toBe(keys[0]);
  });
});

describe("the focus never falls to the page", () => {
  const panel = () => host.querySelector("section");
  const press = async (name: string) => { button(name)!.focus(); await click(name); };

  it("opening goes to the date field; sending and withdrawing stay in the panel, also while it reads", async () => {
    let requests: StudentDeadlineRequest[] = [];
    let hold: (() => void) | null = null;
    let slow = false;
    const read = () => new Promise<Awaited<ReturnType<RequestPort["read"]>>>((r) => { const go = () => r({ kind: "ready", requests }); if (slow) hold = go; else go(); });
    await mount(port({
      read,
      file: async () => { requests = [REQ]; return { kind: "poslano", request: REQ }; },
      withdraw: async () => { requests = [{ ...REQ, state: "withdrawn" }]; return { kind: "povuceno", request: requests[0]! }; },
    }));
    expect(document.activeElement).toBe(document.body); // a load of the page takes no focus
    await press(t.openExtension);
    expect(document.activeElement).toBe(host.querySelector('input[id$="-rok"]'));
    await fill("2026-12-30T12:00", "Bolest.");
    slow = true;
    await press(t.send);
    expect(text()).toContain(t.loading);
    expect(document.activeElement).toBe(panel());
    await act(async () => hold!());
    expect(text()).toContain(t.pending);
    expect(document.activeElement).toBe(panel());
    slow = false;
    await press(t.withdraw);
    expect(text()).toContain(t.withdrawn);
    expect(document.activeElement).toBe(panel());
  });

  it("checking the state stays in the panel; a focus the student moved elsewhere is not taken back", async () => {
    let requests: StudentDeadlineRequest[] = [];
    await mount(port({ read: async () => ({ kind: "ready", requests }), file: async () => { requests = [REQ]; return { kind: "nepoznato" }; },
      withdraw: async () => ({ kind: "povuceno", request: { ...REQ, state: "withdrawn" } }) }));
    await press(t.openExtension);
    await fill("2026-12-30T12:00", "Bolest.");
    await press(t.send);
    await press(t.check);
    expect(document.activeElement).toBe(panel());
    const outside = document.createElement("button");
    document.body.append(outside);
    outside.focus();
    await click(t.withdraw);
    expect(document.activeElement).toBe(outside);
  });
});

describe("withdrawing", () => {
  const waiting = { read: async () => ({ kind: "ready", requests: [REQ] }) as const };
  it("says 'withdrawn' only after the server's answer, then offers the button again", async () => {
    const read = vi.fn().mockResolvedValueOnce({ kind: "ready", requests: [REQ] }).mockResolvedValue({ kind: "ready", requests: [{ ...REQ, state: "withdrawn" }] });
    const withdraw = vi.fn(async () => ({ kind: "povuceno", request: { ...REQ, state: "withdrawn" } }) as const);
    await mount(port({ read, withdraw }));
    await click(t.withdraw);
    expect(withdraw).toHaveBeenCalledWith(A, R);
    expect(text()).toContain(t.withdrawn);
    expect(button(t.openExtension)).toBeDefined();
  });
  it("an unknown answer is not 'withdrawn'", async () => {
    await mount(port(waiting));
    await click(t.withdraw);
    expect(text()).not.toContain(t.withdrawn);
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(t.withdrawUnknown);
    expect(button(t.withdraw)).toBeDefined();
    await click(t.check);
    expect(text()).not.toContain(t.withdrawUnknown);
    expect(text()).toContain(t.pending);
  });
  it("answered meanwhile and the deadline passed too: the state it promises is shown", async () => {
    const read = vi.fn().mockResolvedValueOnce({ kind: "ready", requests: [REQ] }).mockResolvedValue({ kind: "ready", requests: [{ ...REQ, state: "declined", response: "Rok ostaje." }] });
    await mount(port({ read, withdraw: async () => ({ kind: "greska", code: "already_decided" }) }), "late_exception");
    await click(t.withdraw);
    expect(text()).toContain(t.withdrawDecidedRest);
    expect(text()).toContain("Rok ostaje.");
  });
  it("a request the teacher answered meanwhile reads the state again", async () => {
    const read = vi.fn().mockResolvedValueOnce({ kind: "ready", requests: [REQ] }).mockResolvedValue({ kind: "ready", requests: [{ ...REQ, state: "approved" }] });
    await mount(port({ read, withdraw: async () => ({ kind: "greska", code: "already_decided" }) }));
    await click(t.withdraw);
    expect(text()).toContain(t.withdrawDecided);
    expect(text()).toContain(t.approved);
  });
});

describe("accessibility of the form (axe, WCAG 2.2 AA)", () => {
  it("the open form and every state have no violation", async () => {
    for (const requests of [[], [REQ], [{ ...REQ, state: "approved", response: "U redu." }], [{ ...REQ, state: "declined", response: "Ne." }]] as const) {
      await mount(port({ read: async () => ({ kind: "ready", requests }) }));
      if (requests.length === 0) {
        await click(t.openExtension);
        await click(t.send); // shows the problem alert too
      }
      const result = await axe.run(host, {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
        rules: { "color-contrast": { enabled: false } }, // jsdom has no layout.
      });
      expect(result.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((n) => n.target) }))).toEqual([]);
      act(() => root.unmount());
      root = createRoot(host);
    }
  });

  it("the date, kind of reason and reason fields have visible labels", async () => {
    await mount(port());
    await click(t.openExtension);
    const labels = [...document.querySelectorAll("label")].map((l) => l.textContent);
    expect(labels).toEqual(expect.arrayContaining([t.dueField, t.reasonKindField, t.reasonField]));
  });
});
