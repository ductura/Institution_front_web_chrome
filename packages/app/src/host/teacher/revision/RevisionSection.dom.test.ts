// @vitest-environment jsdom
// #594 review, point 1: the banner of the teacher's revision request as a teacher meets it, over a stand-in port.
// Invented request and text only.
import { act, createElement as h, Fragment } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { RevisionRequest } from "@/client/revision-requests";
import { fakeCommentBankPort, FAKE_BANK } from "../comment-bank/fake-port";
import { commentBankMessages as bankText } from "../comment-bank/messages.hr";
import { revisionMessages as t } from "./messages.hr";
import type { ActionOutcome, CreateOutcome, RevisionPort } from "./port";
import RevisionSection, { type RevisionSlots } from "./RevisionSection";

const frame = vi.hoisted(() => ({ due: null as { round: number; dueAt: string | null } | null, receipt: null as string | null }));
const dueReads = vi.hoisted(() => ({ count: 0 }));
vi.mock("../n06/read", () => ({
  readRevisionDue: async () => { dueReads.count += 1; return frame.due; },
  readFrame: async () => ({ kind: "ready", facts: { state: "predano", revisionDue: frame.due,
    ...(frame.receipt === null ? {} : { receipt: { submissionId: frame.receipt } }) } }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no modal dialog; the dialog only needs to be open.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };

const INSTRUCTION = "Ogledna uputa: dopunite uvod jednim izvorom.";
const COMPARE = "/aplikacija/nastavnik/rad/izmisljeni-rad-0001/usporedba";
const answered = { kind: "done", explanation: "Dopunjeno.", revision: 9, isOwn: false, window: "2026-11-06T09:00:00.000Z" };
const request = (state: RevisionRequest["state"], response: object | null = null): RevisionRequest => ({
  id: "8b7a6c5d-4e3f-4a2b-9c1d-0e9f8a7b6c01", number: 1, state, rowSeq: 4, anchor: null,
  versions: [{ version: 1, instruction: INSTRUCTION, requestedRevision: 4, openedIsOwn: true, openedWindow: "2026-11-05T20:40:00.000Z", response, closed: null }],
}) as unknown as RevisionRequest;

let root: Root | null = null;
let host: HTMLElement | null = null;

function portWith(requests: () => RevisionRequest[], withdraw: RevisionPort["withdraw"]) {
  const list = vi.fn(async () => ({ kind: "ok" as const, requests: requests() }));
  const port: RevisionPort = { list, withdraw, create: async () => "ok", accept: async () => "ok", reopen: async () => "ok" };
  return { port, list };
}

async function show(port: RevisionPort, compareHref?: string, onChanged?: () => void) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const slots = (s: RevisionSlots) => h(Fragment, null, s.action, s.banner, s.dialog);
  await act(async () => { root!.render(h(RevisionSection, { documentId: "izmisljeni-rad-0001", current: () => true, port, compareHref, onChanged, children: slots })); });
  await act(async () => {});
}

const button = (label: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent === label) ?? null;
async function click(label: string) {
  const target = button(label);
  if (target === null) throw new Error(`no button ${label}`);
  await act(async () => { target.click(); });
}
const dialog = () => host!.querySelector("dialog");

afterEach(() => {
  frame.due = null; frame.receipt = null;
  act(() => root?.unmount());
  host?.remove();
  root = null; host = null;
});

describe("doradaBanner of an open request", () => {
  it("shows what the student sees, the comparison link and Povuci zahtjev", async () => {
    await show(portWith(() => [request("open")], async () => "ok").port, COMPARE);
    const banner = host!.querySelector(".banner")!;
    expect(banner.textContent).toContain(`${t.studentSees} „${INSTRUCTION}”`);
    const link = [...banner.querySelectorAll("a")].find((a) => a.textContent === t.compare);
    expect(link?.getAttribute("href")).toBe(COMPARE);
    expect(button(t.withdraw)).not.toBeNull();
    expect(button(t.accept)).toBeNull();
  });

  it("F4-NAS-R16: names the deadline of the work's open return next to the request; none without a return", async () => {
    frame.due = { round: 1, dueAt: "2026-11-20T22:59:00.000Z" };
    await show(portWith(() => [request("open")], async () => "ok").port);
    expect(host!.querySelector(".banner")!.textContent).toContain("Zatražena dorada, rok 20.11.2026. u 23:59");
    act(() => root?.unmount()); host?.remove();
    frame.due = { round: 1, dueAt: null };
    await show(portWith(() => [request("open")], async () => "ok").port);
    expect(host!.querySelector(".banner")!.textContent).toContain("Zatražena dorada, bez roka");
    act(() => root?.unmount()); host?.remove();
    frame.due = null;
    await show(portWith(() => [request("open")], async () => "ok").port);
    expect(host!.querySelector(".banner")!.textContent).not.toContain("Zatražena dorada");
  });

  it("sitno-revision-due-404: reads the deadline only when a request exists; an empty state raises no call", async () => {
    dueReads.count = 0;
    await show(portWith(() => [], async () => "ok").port);
    expect(dueReads.count).toBe(0);
    act(() => root?.unmount()); host?.remove();
    await show(portWith(() => [request("open")], async () => "ok").port);
    expect(dueReads.count).toBe(1);
  });

  it("F4-NAS-R16: tells the frame about a confirmed change, not about a refusal", async () => {
    const onChanged = vi.fn();
    const refuse = vi.fn(async (): Promise<ActionOutcome> => "forbidden" as ActionOutcome);
    await show(portWith(() => [request("open")], refuse).port, COMPARE, onChanged);
    await click(t.withdraw); await click(t.withdrawConfirm);
    expect(onChanged).not.toHaveBeenCalled();
    act(() => root?.unmount()); host?.remove();
    await show(portWith(() => [request("open")], async () => "ok").port, COMPARE, onChanged);
    await click(t.withdraw); await click(t.withdrawConfirm);
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it("has no comparison link when the frame gives none", async () => {
    await show(portWith(() => [request("open")], async () => "ok").port);
    expect([...host!.querySelectorAll("a")].map((a) => a.textContent)).not.toContain(t.compare);
  });

  it("offers no Povuci zahtjev once the student answered", async () => {
    await show(portWith(() => [request("responded", answered)], async () => "ok").port, COMPARE);
    expect(button(t.withdraw)).toBeNull();
    expect(button(t.accept)).not.toBeNull();
  });
});

describe("Povuci zahtjev", () => {
  it("asks first; Odustani sends nothing", async () => {
    const withdraw = vi.fn(async (): Promise<ActionOutcome> => "ok");
    await show(portWith(() => [request("open")], withdraw).port, COMPARE);
    await click(t.withdraw);
    expect(dialog()?.textContent).toContain(t.withdrawTitle);
    expect(dialog()?.textContent).toContain(t.withdrawExplain);
    await click(t.cancel);
    expect(dialog()).toBeNull();
    expect(withdraw).not.toHaveBeenCalled();
  });

  it("says withdrawn only after the server confirmed, then reads the requests again", async () => {
    let state: RevisionRequest["state"] = "open";
    let confirm: (o: ActionOutcome) => void = () => {};
    const withdraw = vi.fn(() => new Promise<ActionOutcome>((resolve) => { confirm = resolve; }));
    const { port, list } = portWith(() => [request(state)], withdraw);
    await show(port, COMPARE);
    await click(t.withdraw);
    await click(t.withdrawConfirm);
    expect(withdraw).toHaveBeenCalledWith(expect.objectContaining({ id: "8b7a6c5d-4e3f-4a2b-9c1d-0e9f8a7b6c01", rowSeq: 4 }));
    expect(host!.textContent).not.toContain(t.withdrawn);
    expect(button(t.withdraw)?.disabled).toBe(true);
    state = "withdrawn";
    await act(async () => { confirm("ok"); });
    await act(async () => {});
    expect(host!.textContent).toContain(t.withdrawn);
    expect(list).toHaveBeenCalledTimes(2);
    expect(host!.querySelector(".banner")).toBeNull();
    expect(host!.querySelector('p[role="alert"]')).toBeNull();
  });

  it("keeps the request and names a refusal in role=alert, without a toast", async () => {
    const outcomes: [Exclude<ActionOutcome, "ok">, string][] = [["conflict", t.errors.conflict], ["forbidden", t.errors.forbidden], ["unavailable", t.errors.unavailable]];
    for (const [outcome, message] of outcomes) {
      await show(portWith(() => [request("open")], async () => outcome).port, COMPARE);
      await click(t.withdraw);
      await click(t.withdrawConfirm);
      expect(host!.querySelector('p[role="alert"]')?.textContent).toBe(message);
      expect(host!.textContent).not.toContain(t.withdrawn);
      expect(button(t.withdraw)).not.toBeNull();
      act(() => root?.unmount());
      host?.remove();
    }
  });
});

describe("Iz banke u uputi za doradu", () => {
  const textarea = () => dialog()!.querySelector("textarea") as HTMLTextAreaElement;
  async function open() {
    const { port } = portWith(() => [], async () => "ok");
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const slots = (x: RevisionSlots) => h(Fragment, null, x.action, x.banner, x.dialog);
    await act(async () => { root!.render(h(RevisionSection, { documentId: "izmisljeni-rad-0001", current: () => true, port, bank: fakeCommentBankPort(), children: slots })); });
    await act(async () => {});
    await click(t.ask);
  }
  const type = async (value: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(textarea(), value);
      textarea().dispatchEvent(new Event("input", { bubbles: true }));
    });
  };

  it("puts the chosen bank text into the instruction after what the teacher wrote", async () => {
    await open();
    await type("Dopunite uvod.");
    await click(bankText.pickerOpen);
    // The picker dialog is the last open dialog; the second "Umetni" belongs to the second entry.
    const insert = [...document.body.querySelectorAll("button")].filter((b) => b.textContent === bankText.pickerInsert);
    await act(async () => { insert[1]!.click(); });
    await act(async () => {});
    expect(textarea().value).toBe(`Dopunite uvod.\n\n${FAKE_BANK[1]!.body}`);
  });
});

it("updates the active work after a student's response and closes the outdated withdrawal confirmation", async () => {
  vi.useFakeTimers();
  try {
    let latest = request("open");
    const onChanged = vi.fn();
    const withdraw = vi.fn(async () => "ok" as const);
    const { port, list } = portWith(() => [latest], withdraw);
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    const slots = (s: RevisionSlots) => h(Fragment, null, s.action, s.banner, s.dialog);
    await act(async () => { root!.render(h(RevisionSection, {
      documentId: "d1", current: () => true, port, onChanged, children: slots,
      liveFacts: { assignmentId: "a1", studentName: null, previousId: null, nextId: null, state: "predano", receipt: null,
        revisionDue: { round: 1, dueAt: "2026-11-20T22:59:00.000Z" } },
    })); });
    const details = host.querySelector<HTMLDetailsElement>("details.banner")!;
    const summary = details.querySelector("summary")!;
    expect(details.open).toBe(false);
    expect(summary.textContent).toContain(t.stateTitle(t.states.open));
    expect(summary.textContent).toContain("20.11.2026. u 23:59");
    expect(summary.textContent).not.toContain(INSTRUCTION);
    summary.click();
    expect(details.open).toBe(true);
    await click(t.withdraw);
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(button(t.withdrawConfirm)).not.toBeNull();
    expect(onChanged).not.toHaveBeenCalled();
    latest = { ...request("responded", answered), rowSeq: 5 };
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(list).toHaveBeenCalledTimes(3);
    expect(host.querySelector("details.banner")).toBe(details);
    expect(details.open).toBe(true);
    expect(summary.textContent).toContain(t.stateTitle(t.states.responded));
    summary.click();
    expect(details.open).toBe(false);
    expect(button(t.withdrawConfirm)).toBeNull();
    expect(button(t.withdraw)).toBeNull();
    expect(withdraw).not.toHaveBeenCalled();
    expect(button(t.accept)).not.toBeNull();
    expect(host!.textContent).toContain(answered.explanation);
    expect(onChanged).toHaveBeenCalledTimes(1);
  } finally { vi.useRealTimers(); }
});

describe("Reviewing the student's revision", () => {
  it("distinguishes the requested version, the answer and the version that will be accepted", async () => {
    const item = request("responded", answered);
    const { port } = portWith(() => [item], async () => "ok");
    port.accept = vi.fn(async () => "ok" as const);
    await show(port, COMPARE);
    const review = host!.querySelector(".banner")!;
    expect(review.textContent).toContain(t.instructionVersion(4));
    expect(review.textContent).toContain(t.responseVersion(9));
    expect(review.textContent).toContain(t.decision(9));
    expect(review.querySelector("a")?.getAttribute("href")).toBe(COMPARE);
    await click(t.accept);
    expect(port.accept).toHaveBeenCalledExactlyOnceWith(item);
  });

  it("identifies the accepted version and the original excerpt without another decision", async () => {
    const item = request("accepted", answered);
    const anchor = { nodeId: "n1", quote: "Ogledna rečenica.", prefix: "", suffix: "", startHint: 0, endHint: 19 } as RevisionRequest["anchor"];
    const closed = { as: "accepted" as const, acceptedRevision: 9, isOwn: true, window: answered.window };
    await show(portWith(() => [{ ...item, anchor, versions: [{ ...item.versions[0]!, closed }] }], async () => "ok").port);
    expect(host!.querySelector("blockquote")?.textContent).toBe(anchor.quote);
    expect(host!.textContent).toContain(t.acceptedVersion(9));
    expect(button(t.accept)).toBeNull();
    expect(button(t.reopen)).toBeNull();
  });

  it("shows a previous answer separately and never submits it for the new round", async () => {
    const original = request("responded", answered);
    const newer = { ...original, state: "reopened" as const, versions: [
      ...original.versions, { ...original.versions[0]!, version: 2, instruction: "Navedite i stranicu.", requestedRevision: 9, response: null },
    ] };
    await show(portWith(() => [newer], async () => "ok").port);
    const history = host!.querySelector("details")!;
    expect(history.querySelector("summary")?.textContent).toBe(t.previous(1));
    expect(history.textContent).toContain(answered.explanation);
    expect(history.textContent).not.toContain("Navedite i stranicu.");
    expect(button(t.accept)).toBeNull();
  });

  it("offers a fresh read after a conflict without replaying the decision", async () => {
    let latest = request("responded", answered);
    const { port } = portWith(() => [latest], async () => "ok");
    port.accept = vi.fn(async () => "conflict" as const);
    await show(port);
    await click(t.accept);
    expect(button(t.accept)?.disabled).toBe(true);
    expect(button(t.reopen)?.disabled).toBe(true);
    latest = { ...request("accepted", answered), rowSeq: 5 };
    await click(t.refresh);
    expect(button(t.accept)).toBeNull();
    expect(host!.querySelector('p[role="alert"]')).toBeNull();
    expect(port.accept).toHaveBeenCalledTimes(1);
  });
});

describe("returning the displayed submission", () => {
  const first = "00000000-0000-4000-8000-000000000022";
  const second = "00000000-0000-4000-8000-000000000023";
  const due = "2099-12-01";
  async function setup(outcome: CreateOutcome) {
    const { port } = portWith(() => [], async () => "ok");
    const create = vi.fn(async () => outcome);
    port.create = create;
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    const current = () => true;
    const slots = (s: RevisionSlots) => h(Fragment, null, s.action, s.banner, s.dialog,
      h("button", { onClick: () => s.prepare?.({ instruction: INSTRUCTION, due }) }, "Plan"));
    const render = async (id: string, visibleSubmissionId: string | null = id) => {
      await act(async () => root!.render(h(RevisionSection, {
        documentId: "d1", current, port, children: slots, visibleSubmissionId,
        liveFacts: { assignmentId: "a1", studentName: null, previousId: null, nextId: null, state: "predano",
          receipt: { submissionId: id, version: 3, record: "continuous", afterDeadline: false, dueAt: "", submittedAt: "" } },
      })));
    };
    return { render, create };
  }

  it("locks the deadline and closes an open calendar until a delayed 409 preserves the draft", async () => {
    const { render, create } = await setup("ok");
    let finish!: (outcome: ActionOutcome) => void;
    create.mockReturnValueOnce(new Promise<ActionOutcome>((resolve) => { finish = resolve; }));
    await render(first);
    await click("Plan");
    const picker = () => dialog()!.querySelector<HTMLButtonElement>(`button[aria-label="${t.dateChoose}"]`)!;
    const field = () => dialog()!.querySelector<HTMLInputElement>('input[inputmode="numeric"]')!;
    const deadline = field().value;
    expect(deadline).toContain("2099");
    await act(async () => { picker().click(); });
    expect(dialog()?.querySelector('[role="grid"]')).not.toBeNull();
    await click(t.send);
    expect(field().disabled).toBe(true);
    expect(picker().disabled).toBe(true);
    expect(dialog()?.querySelector('[role="grid"]')).toBeNull();
    await act(async () => { finish("conflict"); });
    expect(dialog()?.textContent).toContain(t.receiptChanged);
    expect(field().value).toBe(deadline);
    expect(dialog()?.querySelector("textarea")?.value).toBe(INSTRUCTION);
    expect(button(t.send)?.disabled).toBe(true);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("binds a plan to its original receipt and keeps the instruction after a conflict", async () => {
    const { render, create } = await setup("conflict");
    await render(first);
    await click("Plan");
    await click(t.send);
    expect(create).toHaveBeenCalledExactlyOnceWith("d1", {
      instruction: INSTRUCTION, dueAt: "2099-12-01T22:59:00.000Z", expectedSubmissionId: first,
    });
    expect(dialog()?.textContent).toContain(t.receiptChanged);
    expect(dialog()?.querySelector("textarea")?.value).toBe(INSTRUCTION);
    expect(button(t.send)?.disabled).toBe(true);
    await click(t.send);
    expect(create).toHaveBeenCalledTimes(1);
    expect(host!.textContent).not.toContain(t.sent);
  });

  it("never retargets the open request even when the new submission has the same revision", async () => {
    const { render, create } = await setup("ok");
    await render(first);
    await click("Plan");
    expect(button(t.send)?.disabled).toBe(false);
    await render(second);
    expect(dialog()?.querySelector("textarea")?.value).toBe(INSTRUCTION);
    expect(button(t.send)?.disabled).toBe(true);
    await click(t.send);
    expect(create).not.toHaveBeenCalled();
    await click(t.cancel);
    await click("Plan");
    await click(t.send);
    expect(create).toHaveBeenCalledExactlyOnceWith("d1", expect.objectContaining({ expectedSubmissionId: second }));
    expect(dialog()).toBeNull();
  });

  it("blocks an unconfirmed target instead of binding a later receipt silently", async () => {
    const { render, create } = await setup("ok");
    await render(first, null);
    await click(t.ask);
    expect(button(t.send)?.disabled).toBe(true);
    await render(first);
    expect(button(t.send)?.disabled).toBe(true);
    expect(create).not.toHaveBeenCalled();
  });

  it("after a 409 names the new submission, links to it and keeps the instruction for an explicit new request", async () => {
    const { render, create } = await setup("conflict");
    await render(first);
    await click("Plan");
    await click(t.send);
    await render(second);
    expect(dialog()?.textContent).toContain(t.newSubmission);
    const link = [...dialog()!.querySelectorAll("a")].find((a) => a.textContent?.startsWith(t.openNewest));
    expect(link?.getAttribute("href")).toContain("d1");
    expect(link?.getAttribute("target")).toBe("_blank");
    expect(dialog()?.querySelector("textarea")?.value).toBe(INSTRUCTION);
    expect(create).toHaveBeenCalledTimes(1);
    await click(t.cancel);
    await click(t.ask);
    expect(dialog()?.querySelector("textarea")?.value).toBe(INSTRUCTION);
    expect(create).toHaveBeenCalledTimes(1);
    create.mockResolvedValueOnce("ok");
    await click(t.send);
    expect(create).toHaveBeenCalledTimes(2);
    expect(create).toHaveBeenLastCalledWith("d1", expect.objectContaining({ instruction: INSTRUCTION, expectedSubmissionId: second }));
    await click(t.ask);
    expect(dialog()?.querySelector("textarea")?.value).toBe("");
  });

  it("does not claim that nothing was sent when the answer was lost and a new submission arrives", async () => {
    const { render, create } = await setup("unconfirmed");
    await render(first);
    await click("Plan");
    await click(t.send);
    expect(dialog()?.textContent).toContain(t.unsure);
    await render(second);
    expect(dialog()?.textContent).toContain(t.newSubmissionUnsure);
    expect(dialog()?.textContent).not.toContain(t.newSubmission);
    expect(button(t.send)?.disabled).toBe(true);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("remembers the lost answer when the next explicit send gets a 409, also after reopening", async () => {
    const { render, create } = await setup("conflict");
    create.mockResolvedValueOnce("unconfirmed");
    await render(first);
    await click("Plan");
    await click(t.send);
    expect(create).toHaveBeenCalledTimes(1);
    await click(t.send);
    expect(create).toHaveBeenCalledTimes(2);
    expect(dialog()?.textContent).toContain(t.unsure);
    expect(dialog()?.textContent).not.toContain(t.receiptChanged);
    await render(second);
    expect(dialog()?.textContent).toContain(t.newSubmissionUnsure);
    expect(dialog()?.querySelector("textarea")?.value).toBe(INSTRUCTION);
    await click(t.cancel);
    await click(t.ask);
    await click(t.send);
    expect(create).toHaveBeenCalledTimes(3);
    expect(dialog()?.textContent).toContain(t.unsure);
    expect(dialog()?.textContent).not.toContain(t.receiptChanged);
  });

  it("on a card that shows no work, a 409 and a new read never let the same click return the unseen submission", async () => {
    frame.receipt = first;
    const { port } = portWith(() => [], async () => "ok");
    const create = vi.fn(async (): Promise<CreateOutcome> => "ok");
    port.create = create;
    await show(port);
    await click(t.ask);
    const field = dialog()!.querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, INSTRUCTION);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const due = dialog()!.querySelector<HTMLInputElement>('input[inputmode="numeric"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(due, "20. 12. 2099.");
      due.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => { due.dispatchEvent(new FocusEvent("focusout", { bubbles: true })); });
    create.mockImplementationOnce(async () => { frame.receipt = second; return "conflict"; });
    await click(t.send);
    expect(create).toHaveBeenCalledExactlyOnceWith("izmisljeni-rad-0001", expect.objectContaining({ expectedSubmissionId: first }));
    await click(t.cancel);
    await click(t.ask);
    expect(dialog()?.querySelector("textarea")?.value).toBe(INSTRUCTION);
    expect(dialog()?.textContent).toContain(t.newSubmission);
    expect(button(t.send)?.disabled).toBe(true);
    await click(t.send);
    expect(create).toHaveBeenCalledTimes(1);

    // Only opening the new submission makes it one the teacher has seen; the return is still a separate click.
    const link = [...dialog()!.querySelectorAll("a")].find((a) => a.textContent?.startsWith(t.openNewest))!;
    await act(async () => { link.click(); });
    expect(create).toHaveBeenCalledTimes(1);
    await click(t.cancel);
    await click(t.ask);
    expect(dialog()?.querySelector("textarea")?.value).toBe(INSTRUCTION);
    await click(t.send);
    expect(create).toHaveBeenCalledTimes(2);
    expect(create).toHaveBeenLastCalledWith("izmisljeni-rad-0001", expect.objectContaining({ expectedSubmissionId: second }));
  });
});
