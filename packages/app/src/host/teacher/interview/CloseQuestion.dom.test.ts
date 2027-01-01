// @vitest-environment jsdom
// OC-55: closing a question of the interview preparation, from the page's table to the server's answer.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { UnsentSources } from "../../shared/unsent/unsent-source";
import type { UnsentSource } from "../../shared/unsent/unsent-text";
import { FAKE_PREPARATION, fakeTeacherPort } from "./fake-port";
import InterviewPage from "./InterviewPage";
import { interviewMessages as text } from "./messages.hr";
import type { InterviewOutcome, InterviewPreparation, InterviewTeacherPort } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const QUESTION = FAKE_PREPARATION.questions[0]!;
const OTHER = { ...QUESTION, id: "3c9f0a1e-7b2d-4e5f-8a6b-1c2d3e4f5a62", mine: false, questionText: "Koji je izvor ove tablice?" };
const INVITED: InterviewPreparation = { ...FAKE_PREPARATION, invitedAt: "2026-11-25T10:00:00.000Z", questions: [QUESTION, OTHER] };
const REASON = "Zapis nije stigao zbog prekida veze.";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
});

describe("closing a question of the interview (OC-55)", () => {
  let root: Root | undefined;
  let host: HTMLDivElement;
  let sources: Set<UnsentSource>;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

  const mount = async (port: InterviewTeacherPort) => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    sources = new Set();
    await act(async () => {
      root?.render(h(UnsentSources.Provider, { value: sources }, h(InterviewPage, { port, documentId: "doc", workHref: "/rad", summaryHref: "/sazetak" })));
    });
  };
  const row = (i: number) => host.querySelectorAll("tbody tr")[i]!;
  const dialog = () => host.querySelector("dialog[open]");
  const button = (within: Element, label: string) => [...within.querySelectorAll("button")].find((b) => b.textContent === label);
  const click = async (el: HTMLElement | undefined) => { expect(el).toBeDefined(); await act(async () => { el!.click(); }); };
  const open = (i = 0) => click(button(row(i), text.close));
  const choose = (i: number) => click(dialog()!.querySelectorAll<HTMLInputElement>('input[type="radio"]')[i]);
  const area = () => dialog()?.querySelector("textarea") ?? null;
  const write = async (value: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area(), value);
      area()!.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  const send = () => click(button(dialog()!, text.close));
  const alert = () => dialog()?.querySelector('[role="alert"]')?.textContent;
  const closed = (reason: string, systemError = false): InterviewPreparation =>
    ({ ...INVITED, questions: [{ ...QUESTION, closing: { closedAt: "2026-12-29T10:00:00.000Z", systemError, reason } }, OTHER] });
  /** Reads in turn (the last one repeats) and one answer to every closing. */
  const answering = (answer: InterviewOutcome<unknown>, ...reads: InterviewOutcome<InterviewPreparation>[]) => {
    const queue: InterviewOutcome<InterviewPreparation>[] = [{ kind: "ok", value: INVITED }, ...reads];
    const closeQuestion = vi.fn(async () => answer);
    return { ...fakeTeacherPort(INVITED), read: async () => (queue.length > 1 ? queue.shift()! : queue[0]!), closeQuestion };
  };

  it("is offered only after the invitation, also for another teacher's question", async () => {
    await mount(fakeTeacherPort({ ...INVITED, invitedAt: null }));
    expect(button(host, text.close)).toBeUndefined();
    act(() => root?.unmount()); document.body.innerHTML = "";
    await mount(fakeTeacherPort(INVITED));
    expect(button(row(0), text.close)).toBeDefined();
    expect(button(row(1), text.close)).toBeDefined();
  });

  it("asks about the system error first, with nothing chosen, and only then for the reason", async () => {
    const port = fakeTeacherPort(INVITED);
    await mount(port);
    await open();
    expect(dialog()!.textContent).toContain(QUESTION.questionText);
    expect(dialog()!.querySelectorAll("input:checked")).toHaveLength(0);
    expect(area()).toBeNull();
    await send();
    expect(alert()).toBe(text.closeCauseEmpty);
    await choose(1);
    expect(alert()).toBeUndefined();
    await write("   ");
    await send();
    expect(dialog()!.textContent).toContain(text.closeReasonEmpty);
    await write("a".repeat(2001));
    await send();
    expect(dialog()!.textContent).toContain(text.closeReasonTooLong(2000));
    expect(port.calls).toEqual([]);
  });

  it.each([[0, true], [1, false]])("sends the choice and the trimmed reason, and shows the closing the server confirmed (%s)", async (choice, systemError) => {
    const port = fakeTeacherPort(INVITED);
    await mount(port);
    await open(1);
    await choose(choice);
    await write(` ${REASON}\n`);
    await send();
    expect(port.calls).toEqual([`close:${OTHER.id}:${systemError}:${REASON}`]);
    expect(dialog()).toBeNull();
    expect(host.textContent).toContain(text.saved);
    expect(row(1).textContent).toContain(text.closedReason(REASON));
    expect(row(1).querySelector("button")).toBeNull();
    // The button that opened the dialog is gone, so the focus stays with the questions.
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement?.contains(row(1))).toBe(true);
  });

  it("locks the dialog while sending, so it is sent once and says nothing before the answer", async () => {
    let answer!: (value: InterviewOutcome<unknown>) => void;
    const port = { ...fakeTeacherPort(INVITED), closeQuestion: vi.fn(() => new Promise<InterviewOutcome<unknown>>((done) => { answer = done; })) };
    await mount(port);
    await open();
    await choose(1);
    await write(REASON);
    await send();
    await click(button(dialog()!, text.closing));
    await act(async () => { dialog()!.dispatchEvent(new Event("cancel", { cancelable: true })); });
    expect(dialog()).not.toBeNull();
    expect(port.closeQuestion).toHaveBeenCalledTimes(1);
    expect(host.textContent).not.toContain(text.saved);
    await act(async () => { answer({ kind: "ok", value: null }); });
    expect(dialog()).toBeNull();
    expect(host.textContent).toContain(text.saved);
  });

  it.each([
    ["rejected", text.rejected], ["notFound", text.closeFailed], ["conflict", text.closeConflict], ["unavailable", text.closeUnconfirmed], ["signedOut", undefined],
  ] as const)("keeps the choice and the reason after %s", async (kind, message) => {
    const port = answering({ kind });
    await mount(port);
    await open();
    await choose(0);
    await write(REASON);
    await send();
    expect(alert()).toBe(message);
    expect(area()!.value).toBe(REASON);
    await send();
    expect(port.closeQuestion).toHaveBeenCalledTimes(2);
    expect(host.textContent).not.toContain(text.saved);
  });

  it.each(["unavailable", "conflict"] as const)("after %s reads again and recognises its own closing as written", async (kind) => {
    await mount(answering({ kind }, { kind: "ok", value: closed(REASON) }));
    await open();
    await choose(1);
    await write(REASON);
    await send();
    expect(dialog()).toBeNull();
    expect(host.textContent).toContain(text.saved);
  });

  it("does not take another teacher's closing for its own, and keeps the written reason in view", async () => {
    await mount(answering({ kind: "conflict" }, { kind: "ok", value: closed("Drugi razlog.") }));
    await open();
    await choose(1);
    await write(REASON);
    await send();
    expect(alert()).toBe(text.closeAlready);
    expect(area()!.value).toBe(REASON);
    expect(button(dialog()!, text.close)!.disabled).toBe(true);
    await click(button(dialog()!, text.cancel));
    expect(dialog()).toBeNull();
    expect(row(0).textContent).toContain("Drugi razlog.");
    expect(host.textContent).not.toContain(text.saved);
  });

  it("keeps the page and the reason when the read after a lost answer fails too", async () => {
    await mount(answering({ kind: "unavailable" }, { kind: "unavailable" }));
    await open();
    await choose(1);
    await write(REASON);
    await send();
    expect(alert()).toBe(text.closeUnconfirmed);
    expect(area()!.value).toBe(REASON);
    expect(row(0)).toBeDefined();
  });

  it("keeps each question's draft through closing the dialog and offers it when the session ends", async () => {
    await mount(fakeTeacherPort(INVITED));
    await open(0);
    await choose(1);
    await write(REASON);
    await click(button(dialog()!, text.cancel));
    await open(1);
    expect(dialog()!.querySelectorAll("input:checked")).toHaveLength(0);
    await click(button(dialog()!, text.cancel));
    expect([...sources].map((ask) => ask(REASON)).filter((held) => held !== null)).toEqual([{ fill: false, about: QUESTION.questionText }]);
    await open(0);
    expect(area()!.value).toBe(REASON);
  });
});
