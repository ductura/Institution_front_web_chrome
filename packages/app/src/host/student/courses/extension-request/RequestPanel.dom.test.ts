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
const REQ: StudentDeadlineRequest = { id: R, kind: "extension", proposedAt: "2026-12-27T22:59:00.000Z", reason: "Bolest.", state: "pending", response: null, createdAt: "2026-12-10T09:00:00.000Z", decidedAt: null };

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

  it("a request of the other kind is not this panel's state", async () => {
    await mount(port({ read: async () => ({ kind: "ready", requests: [{ ...REQ, kind: "late_exception" }] }) }), "extension");
    expect(text()).not.toContain(t.pending);
    expect(button(t.openExtension)).toBeDefined();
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

  it("a late submission asks for no kind of reason and sends none", async () => {
    const p = port();
    await mount(p, "late_exception");
    await click(t.openLate);
    expect(document.querySelector("select")).toBeNull();
    await fill("2026-12-30T12:00", "Bolest.");
    await click(t.send);
    expect(p.file).toHaveBeenCalledWith(A, { kind: "late_exception", proposedAt: expect.any(String), reason: "Bolest." });
  });

  it("reads the requests of its own kind", async () => {
    const p = port();
    await mount(p, "late_exception");
    expect(p.read).toHaveBeenCalledWith(A, "late_exception");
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

  it("cancel closes the form without sending", async () => {
    const p = port();
    await mount(p);
    await click(t.openExtension);
    await click(t.cancel);
    expect(document.querySelector("form")).toBeNull();
    expect(p.file).not.toHaveBeenCalled();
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
