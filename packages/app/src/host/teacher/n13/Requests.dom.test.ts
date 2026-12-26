// @vitest-environment jsdom
// NF-S-PRODULJ-NAST-WEB on the screen: the inbox of students' requests next to the extension form. The decision goes
// through the client and the answer decides the message; after it the lists are read again, so an approval shows at
// once in "Produljeni rokovi". Every name, id and time is invented. The fakes stand in for src/client.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DeadlineRequest, DecisionOutcome } from "../../../../../../src/client/deadline-requests";
import { HostContext, type HostValue } from "../../context";
import N13Extensions from "./Extensions";
import { FAKE_DATA, FAKE_EXTENSIONS, fakeN13Port } from "./fake-port";
import { besideRetry } from "@ductura/ui";
import { n13Messages as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };
const HOST = { base: "/aplikacija", page: { path: "/nastavnik/moji-kolegiji" }, role: "teacher" } as unknown as HostValue;
const q = t.requests;

const REQ = (id: string, studentId: string, over: Partial<DeadlineRequest> = {}): DeadlineRequest => ({
  id, studentId, kind: "extension", proposedAt: "2026-11-20T22:59:00.000Z", reason: `Ogledni razlog ${id}.`, state: "pending", reasonId: null,
  response: null, decidedBy: null, createdAt: "2026-11-06T09:00:00.000Z", decidedAt: null, recordId: null, ...over,
});

describe("N13Extensions requests inbox", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

  async function mount(opts: {
    readRequests?: ReturnType<typeof vi.fn>; decideRequest?: ReturnType<typeof vi.fn>; port?: ReturnType<typeof fakeN13Port>;
  }) {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const readRequests = opts.readRequests ?? vi.fn(async () => ({ kind: "ready", requests: [] }));
    const decideRequest = opts.decideRequest ?? vi.fn(async () => ({ kind: "nepoznato" }));
    await act(async () => {
      root?.render(h(HostContext.Provider, { value: HOST }, h(N13Extensions, {
        assignmentId: "a-1", port: opts.port ?? fakeN13Port(), readLate: async () => ({ kind: "ready", exceptions: [] }) as never,
        readRequests: readRequests as never, decideRequest: decideRequest as never,
      })));
    });
    return { host, readRequests, decideRequest };
  }
  const rows = (host: HTMLElement) => [...host.querySelectorAll("[data-testid='n13-request']")] as HTMLElement[];
  const set = async (el: HTMLElement, value: string) => {
    const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLTextAreaElement.prototype;
    await act(async () => {
      Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
      el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
    });
  };
  const click = async (row: HTMLElement, label: string) => {
    await act(async () => { [...row.querySelectorAll("button")].find((b) => b.textContent === label)!.click(); });
  };

  it("shows the common deadline and retains drafts while switching between a request and a new extension", async () => {
    const { host, decideRequest } = await mount({ readRequests: vi.fn(async () => ({ kind: "ready", requests: [REQ("r-1", "s-1")] })) });
    expect(host.querySelector("time")?.textContent).toBe("14. 11. 2026. u 23:59");
    const row = rows(host)[0]!;
    expect(row.querySelector("[role=group]")?.hasAttribute("hidden")).toBe(true);
    await click(row, t.review);
    expect(row.querySelector("[role=group]")?.hasAttribute("hidden")).toBe(false);
    // Only the request and the two decisions until one is chosen.
    expect(row.querySelector("select, textarea")).toBeNull();
    await click(row, q.decline);
    await set(row.querySelector("textarea")!, "Provjera nacrta");
    await click(row, t.hide);
    expect(row.querySelector("[role=group]")?.hasAttribute("hidden")).toBe(true);
    expect(host.querySelector("dialog")).toBeNull();
    await click(host, t.formTitle);
    expect(host.querySelector("dialog[open]")).not.toBeNull();
    await act(async () => host.querySelector<HTMLButtonElement>(`dialog button[aria-label="${t.close}"]`)!.click());
    expect(host.querySelector("dialog")).toBeNull();
    await click(row, t.review);
    expect(row.querySelector("textarea")!.value).toBe("Provjera nacrta");
    expect(decideRequest).not.toHaveBeenCalled();
  });

  it("does not submit an all-only reason after the student list recovers on refresh", async () => {
    const record = vi.fn(async () => ({ kind: "nepoznato" as const }));
    const port = fakeN13Port();
    const read = vi.fn(port.read).mockResolvedValueOnce({ kind: "ready", data: { ...FAKE_DATA, students: null } });
    const readRequests = vi.fn().mockResolvedValueOnce({ kind: "nepoznato" }).mockResolvedValue({ kind: "ready", requests: [] });
    const { host } = await mount({ port: { read, record }, readRequests });
    await click(host, t.formTitle);
    const form = host.querySelector<HTMLElement>(`section[aria-label="${t.formTitle}"]`)!;
    const reason = form.querySelector("select")!;
    await set(reason, "all");
    await click(form, t.quickStep(1));
    expect(reason.value).toBe("all");
    await click(host, t.retry);
    expect(form.querySelector<HTMLInputElement>("input[value=one]")!.checked).toBe(true);
    const student = form.querySelector<HTMLInputElement>("[role=combobox]")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(student, "Ana");
      student.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => form.querySelector<HTMLElement>("[role=option]")!.click());
    expect(student.value).toBe("Ana Horvat");
    expect(reason.value).toBe("");
    expect(form.querySelector<HTMLInputElement>("input[type=datetime-local]")!.value).toBe("2026-11-15T23:59");
    await click(form, t.save);
    expect(host.textContent).toContain(t.missing);
    expect(record).not.toHaveBeenCalled();
  });

  it("lists only the open requests with name, proposed date and reason, and counts them for this task only", async () => {
    const list = [REQ("r-1", "s-1"), REQ("r-2", "s-2", { state: "approved" }), REQ("r-3", "s-4", { kind: "late_exception" })];
    const { host } = await mount({ readRequests: vi.fn(async () => ({ kind: "ready", requests: list })) });
    expect(host.querySelector("[data-testid='n13-requests-count']")?.textContent).toBe(`${q.open}: 2`);
    const [first, second] = rows(host);
    expect(first!.textContent).toContain("Ana Horvat");
    expect(first!.textContent).toContain(`${q.until} 20. 11. 2026. u 23:59`);
    expect(first!.textContent).toContain("Ogledni razlog r-1.");
    expect(second!.textContent).toContain(q.rowLate);
    expect(rows(host)).toHaveLength(2);
    // PRODUCT §5: no figure per student on the page.
    expect(host.textContent).not.toMatch(/zahtjeva (od|po|studenta)/);
  });

  it("names the kind in the closed row and decides a late submission as one (ARH-E1)", async () => {
    const list = [REQ("r-1", "s-1"), REQ("r-3", "s-4", { kind: "late_exception", reasonId: "technical" })];
    const decideRequest = vi.fn(async (): Promise<DecisionOutcome> => ({ kind: "nepoznato" }));
    const { host } = await mount({ readRequests: vi.fn(async () => ({ kind: "ready", requests: list })), decideRequest });
    const [extension, late] = rows(host);
    const line = (row: HTMLElement) => row.querySelector("strong + span")?.textContent;
    expect(line(extension!)).toBe("Produljenje roka, do 20. 11. 2026. u 23:59");
    expect(line(late!)).toBe("Predaja nakon roka, do 20. 11. 2026. u 23:59");
    expect(extension!.textContent).toContain(q.proposedHint);
    expect(late!.textContent).toContain(q.proposedHintLate);
    await click(late!, t.review);
    await click(late!, q.approve);
    await click(late!, q.confirmApprove);
    expect(decideRequest).toHaveBeenLastCalledWith("a-1", { id: "r-3", kind: "late_exception" }, { decision: "approve", reasonId: "technical", response: "" });
    await click(late!, q.decline);
    expect(late!.querySelector("select")).toBeNull();
    await set(late!.querySelector("textarea")!, "Ogledni razlog.");
    await click(late!, q.confirmDecline);
    expect(decideRequest).toHaveBeenLastCalledWith("a-1", { id: "r-3", kind: "late_exception" }, { decision: "decline", response: "Ogledni razlog." });
  });

  it("keeps the row's actions as quiet text; the arrow only while the action opens the decision (ARH-E1)", async () => {
    const { host } = await mount({ readRequests: vi.fn(async () => ({ kind: "ready", requests: [REQ("r-1", "s-1")] })) });
    const row = rows(host)[0]!;
    const toggle = row.querySelector<HTMLButtonElement>("button[aria-expanded]")!;
    expect(toggle.hasAttribute("data-opens")).toBe(true);
    await click(row, t.review);
    expect(toggle.hasAttribute("data-opens")).toBe(false);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    const decline = [...row.querySelectorAll("button")].find((b) => b.textContent === q.decline)!;
    expect(decline.className).toBe(toggle.className);
    // Each decision opens its field, so it has the arrow until it is chosen.
    expect(decline.hasAttribute("data-opens")).toBe(true);
    await click(row, q.decline);
    // The arrow stays on the chosen one too; the underline says which is chosen.
    expect(decline.hasAttribute("data-opens")).toBe(true);
    expect(decline.getAttribute("aria-pressed")).toBe("true");
  });

  it("says a failed read with a button and never 'no open requests'", async () => {
    const readRequests = vi.fn(async () => ({ kind: "nepoznato" }));
    const { host } = await mount({ readRequests });
    expect(host.textContent).toContain(besideRetry(q.unavailable));
    expect(host.textContent).not.toContain(q.empty);
    await act(async () => { [...host.querySelectorAll("button")].find((b) => b.textContent === t.retry)!.click(); });
    expect(readRequests.mock.calls.length).toBeGreaterThan(1);
  });

  it("says there are no open requests only when the server listed none", async () => {
    const { host } = await mount({});
    expect(host.querySelector("[data-testid='n13-requests-empty']")?.textContent).toBe(q.empty);
  });

  it("approves with the chosen reason and response, then reads the lists again (the approval shows at once)", async () => {
    const approved = REQ("r-1", "s-1", { state: "approved", decidedAt: "2026-11-07T08:00:00.000Z", recordId: "e-9" });
    const decideRequest = vi.fn(async (): Promise<DecisionOutcome> => ({ kind: "odluceno", request: approved }));
    let calls = 0;
    const readRequests = vi.fn(async () => ({ kind: "ready", requests: calls++ === 0 ? [REQ("r-1", "s-1")] : [approved] }));
    const reads = vi.fn(async () => ({ kind: "ready" as const, data: { ...FAKE_DATA, extensions: FAKE_EXTENSIONS } }));
    const port = { ...fakeN13Port(), read: reads };
    const { host } = await mount({ readRequests, decideRequest, port });
    const [row] = rows(host);
    await click(row!, t.review);
    await click(row!, q.approve);
    expect(row!.querySelector("textarea")).toBeNull();
    await set(row!.querySelector("select")!, "technical");
    await click(row!, q.addNote);
    await set(row!.querySelector("textarea")!, " U redu, dogovoreno. ");
    await click(row!, q.confirmApprove);
    expect(decideRequest).toHaveBeenCalledWith("a-1", { id: "r-1", kind: "extension" }, { decision: "approve", reasonId: "technical", response: " U redu, dogovoreno. " });
    expect(host.querySelector("[data-testid='n13-request-note']")?.textContent).toContain(q.approved);
    expect(reads.mock.calls.length).toBe(2);
    expect(host.querySelector("[data-testid='n13-requests-empty']")).not.toBeNull();
  });

  it("offers the student's reason as the approval reason and shows it next to the note (ARH-E1)", async () => {
    const decideRequest = vi.fn(async (): Promise<DecisionOutcome> => ({ kind: "nepoznato" }));
    const { host } = await mount({ readRequests: vi.fn(async () => ({ kind: "ready", requests: [REQ("r-1", "s-1", { reasonId: "agreement" })] })), decideRequest });
    const [row] = rows(host);
    await click(row!, t.review);
    await click(row!, q.approve);
    expect(row!.querySelector("select")!.value).toBe("agreement");
    expect(row!.textContent).toContain(`${q.reasonOf}: ${t.reasons.agreement}. Ogledni razlog r-1.`);
    await click(row!, q.confirmApprove);
    expect(decideRequest).toHaveBeenCalledWith("a-1", { id: "r-1", kind: "extension" }, { decision: "approve", reasonId: "agreement", response: "" });
  });

  it("asks for a reason before approving and sends nothing", async () => {
    const decideRequest = vi.fn();
    const { host } = await mount({ readRequests: vi.fn(async () => ({ kind: "ready", requests: [REQ("r-1", "s-1")] })), decideRequest });
    await click(rows(host)[0]!, t.review);
    await click(rows(host)[0]!, q.approve);
    await click(rows(host)[0]!, q.confirmApprove);
    expect(rows(host)[0]!.querySelector("[role=alert]")?.textContent).toBe(q.needReason);
    expect(decideRequest).not.toHaveBeenCalled();
  });

  it("declines only with a written reason; the note follows the server's answer", async () => {
    const declined = REQ("r-1", "s-1", { state: "declined" });
    const decideRequest = vi.fn(async (): Promise<DecisionOutcome> => ({ kind: "odluceno", request: declined }));
    const { host } = await mount({ readRequests: vi.fn(async () => ({ kind: "ready", requests: [REQ("r-1", "s-1")] })), decideRequest });
    await click(rows(host)[0]!, t.review);
    await click(rows(host)[0]!, q.decline);
    await click(rows(host)[0]!, q.confirmDecline);
    expect(rows(host)[0]!.querySelector("[role=alert]")?.textContent).toBe(q.needResponse);
    expect(decideRequest).not.toHaveBeenCalled();
    await set(rows(host)[0]!.querySelector("textarea")!, "Ogledni razlog odbijanja.");
    await click(rows(host)[0]!, q.confirmDecline);
    expect(decideRequest).toHaveBeenCalledWith("a-1", { id: "r-1", kind: "extension" }, { decision: "decline", response: "Ogledni razlog odbijanja." });
    expect(host.querySelector("[data-testid='n13-request-note']")?.textContent).toContain(q.declined);
  });

  it("an unknown outcome is not a success and the request stays on screen", async () => {
    const { host, readRequests } = await mount({
      readRequests: vi.fn(async () => ({ kind: "ready", requests: [REQ("r-1", "s-1")] })),
      decideRequest: vi.fn(async (): Promise<DecisionOutcome> => ({ kind: "nepoznato" })),
    });
    await click(rows(host)[0]!, t.review);
    await click(rows(host)[0]!, q.decline);
    await set(rows(host)[0]!.querySelector("textarea")!, "Ogledni razlog.");
    await click(rows(host)[0]!, q.confirmDecline);
    expect(host.querySelector("[data-testid='n13-request-note']")?.textContent).toContain(q.unknown);
    expect(rows(host)).toHaveLength(1);
    expect(readRequests).toHaveBeenCalledTimes(1);
  });

  it("a refused approval (the time is no longer later than the deadline) says the request is still open", async () => {
    const { host } = await mount({
      readRequests: vi.fn(async () => ({ kind: "ready", requests: [REQ("r-1", "s-1")] })),
      decideRequest: vi.fn(async (): Promise<DecisionOutcome> => ({ kind: "greska", code: "invalid" })),
    });
    await click(rows(host)[0]!, t.review);
    await click(rows(host)[0]!, q.approve);
    await set(rows(host)[0]!.querySelector("select")!, "justified");
    await click(rows(host)[0]!, q.confirmApprove);
    expect(host.querySelector("[data-testid='n13-request-note']")?.textContent).toContain(q.refusedRest);
    expect(rows(host)).toHaveLength(1);
  });

  it("a request decided meanwhile (409) is said so and the lists are read again", async () => {
    const readRequests = vi.fn(async () => ({ kind: "ready", requests: [REQ("r-1", "s-1")] }));
    const { host } = await mount({ readRequests, decideRequest: vi.fn(async (): Promise<DecisionOutcome> => ({ kind: "greska", code: "already_decided" })) });
    await click(rows(host)[0]!, t.review);
    await click(rows(host)[0]!, q.decline);
    await set(rows(host)[0]!.querySelector("textarea")!, "Ogledni razlog.");
    await click(rows(host)[0]!, q.confirmDecline);
    expect(host.querySelector("[data-testid='n13-request-note']")?.textContent).toContain(q.alreadyDecided);
    expect(readRequests.mock.calls.length).toBe(2);
  });
});
