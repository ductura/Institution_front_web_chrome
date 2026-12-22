// @vitest-environment jsdom
// NF-N-PRIGOVOR-WEB: the teacher's answer to the objections of one work, alone and inside the marks card.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { objectionAnswerHr as t } from "./messages.hr";
import { ObjectionAnswers } from "./ObjectionAnswers";
import { shownFixture } from "../shown-submission.fixture";
import { RubricMarks } from "./RubricMarks";
import type { Call } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

const P1 = "00000000-0000-4000-8000-0000000000a1";
const P2 = "00000000-0000-4000-8000-0000000000a2";
const O1 = "00000000-0000-4000-8000-0000000000b1";
const O2 = "00000000-0000-4000-8000-0000000000b2";
const row = (over: Record<string, unknown> = {}) => ({
  id: O1, publicationId: P1, criterionId: "tema", nodeId: null, text: "Ne slažem se s razinom.", state: "received", answer: null,
  correctedPublicationId: null, createdAt: "2026-12-11T09:00:00.000Z", answeredAt: null,
  documentId: "d1", studentId: "00000000-0000-4000-8000-0000000000c1", answeredBy: null, ...over,
});
const ok = (body: unknown) => ({ ok: true, status: 200, body });
const LEVELS = [0, 1, 2].map((i) => ({ label: `Razina ${i + 1}`, descriptor: "" }));

function client(rows: unknown[], over: Record<string, (input: { body?: unknown; params?: Record<string, string> }) => unknown> = {}) {
  const table: Record<string, (input: { body?: unknown; params?: Record<string, string> }) => unknown> = {
    "teacher.work.get": () => ok({ documentId: "d1", assignmentId: "a1" }),
    "teacher.assessment-objections.get": () => ok({ objections: rows }),
    "teacher.assignment-rubric.get": () => ok({ version: 1, criteria: [{ id: "tema", title: "Tema", levels: LEVELS }, { id: "arg", title: "Argument", levels: LEVELS }] }),
    "teacher.work-rubric.get": () => ok({ rubricVersion: 1, marks: [{ criterionId: "tema", level: 2, note: null }] }),
    "teacher.assessment-publication.post": ({ body }) => ok({ id: P2, replaces: P1, publishedAt: "2026-12-13T10:00:00.000Z", ...(body as object) }),
    "teacher.assessment-objection-answer.post": ({ body, params }) => ok({ objection: row({
      id: params!.objectionId, state: (body as { outcome: string }).outcome, answer: (body as { text: string }).text,
      answeredAt: "2026-12-13T11:00:00.000Z", answeredBy: "00000000-0000-4000-8000-0000000000d1",
      correctedPublicationId: (body as { correctedPublicationId?: string }).correctedPublicationId ?? null }) }),
    ...over,
  };
  return vi.fn(async (id: string, input: { body?: unknown; params?: Record<string, string> }) => table[id]!(input)) as unknown as Call & ReturnType<typeof vi.fn>;
}

describe("ObjectionAnswers", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const settle = async () => { for (let i = 0; i < 10; i += 1) await act(async () => { await Promise.resolve(); }); };
  const mount = async (el: ReturnType<typeof h>) => {
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => root!.render(el));
    await settle();
    return host;
  };
  const only = (call: Call, corrected: string | null = null, onSessionEnd = vi.fn()) => mount(h(ObjectionAnswers, { documentId: "d1", call, correctedPublicationId: corrected, onSessionEnd }));
  const type = async (el: HTMLTextAreaElement, value: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === label) as HTMLButtonElement | undefined;

  it("lists only the objections of this work, alphabetically by criterion, each with its state in words", async () => {
    const host = await only(client([row(), row({ id: O2, criterionId: "arg" }), row({ id: "00000000-0000-4000-8000-0000000000b3", documentId: "d2" })]));
    expect([...host.querySelectorAll("[data-testid=objection-item] strong")].map((e) => e.textContent)).toEqual(["Argument", "Tema"]);
    expect(host.querySelector("[data-testid=objection-state]")?.textContent).toContain("Zaprimljen, čeka odgovor nastavnika");
    expect(host.textContent).not.toMatch(/%|\bbod|zbroj|sumnj/i);
  });

  it("an answer is shown as recorded only after the server confirms; it sends outcome answered", async () => {
    const call = client([row()]);
    const host = await only(call);
    expect(button(t.send)?.disabled).toBe(true);
    await type(host.querySelector("textarea")!, "Razina je ostala; pregledao sam argumente.");
    await act(async () => { button(t.send)!.click(); });
    await settle();
    expect(call).toHaveBeenCalledWith("teacher.assessment-objection-answer.post", { params: { assignmentId: "a1", objectionId: O1 }, query: undefined, body: { outcome: "answered", text: "Razina je ostala; pregledao sam argumente." } });
    expect(host.querySelector("[data-testid=prigovor-poruka]")?.textContent).toBe(t.recorded);
    expect(host.querySelector("[data-testid=objection-answer]")?.textContent).toContain("pregledao sam argumente");
    expect(host.querySelector("[data-testid=prigovor-odgovor]")).toBeNull();
  });

  it("a failed answer stays unanswered and keeps the text", async () => {
    const host = await only(client([row()], { "teacher.assessment-objection-answer.post": () => ({ ok: false, status: 503, code: "unavailable" }) }));
    await type(host.querySelector("textarea")!, "Odgovor.");
    await act(async () => { button(t.send)!.click(); });
    await settle();
    expect(host.textContent).toContain(t.unconfirmed);
    expect(host.querySelector("[data-testid=objection-answer]")).toBeNull();
    expect(host.querySelector("textarea")?.value).toBe("Odgovor.");
  });

  it("the correction option is off until a correction was published, and then sends outcome corrected with that publication", async () => {
    const off = await only(client([row()]));
    expect((off.querySelector("input[type=checkbox]") as HTMLInputElement).disabled).toBe(true);
    expect(off.textContent).toContain(t.correctedHint);
    act(() => root!.unmount());
    document.body.innerHTML = "";
    const call = client([row()]);
    const host = await only(call, P2);
    const box = host.querySelector("input[type=checkbox]") as HTMLInputElement;
    expect(box.disabled).toBe(false);
    await act(async () => { box.click(); });
    await type(host.querySelector("textarea")!, "Ispravljeno.");
    await act(async () => { button(t.send)!.click(); });
    await settle();
    expect(call).toHaveBeenCalledWith("teacher.assessment-objection-answer.post", expect.objectContaining({ body: { outcome: "corrected", text: "Ispravljeno.", correctedPublicationId: P2 } }));
    expect(host.querySelector("[data-testid=objection-state]")?.textContent).toContain("ispravio procjenu");
  });

  it("inside the marks card, a correction published there is the one an answer names", async () => {
    const call = client([row()]);
    const host = await mount(h(RubricMarks, { documentId: "d1", call, submission: shownFixture() }));
    expect((host.querySelector("[data-testid=prigovor-odgovor] input[type=checkbox]") as HTMLInputElement).disabled).toBe(true);
    const tick = [...host.querySelectorAll<HTMLInputElement>("fieldset input[type=checkbox]")][0]!;
    await act(async () => { tick.click(); });
    await act(async () => { button("Objavi ispravak")?.click() ?? button("Objavi")!.click(); });
    await act(async () => { button("Objavi studentu")!.click(); });
    await settle();
    expect((host.querySelector("[data-testid=prigovor-odgovor] input[type=checkbox]") as HTMLInputElement).disabled).toBe(false);
  });

  it("states: none; unavailable with a retry; 403, 404 and 401", async () => {
    expect((await only(client([]))).querySelector("[data-testid=prigovor-nema]")?.textContent).toBe(t.none);
    act(() => root!.unmount()); document.body.innerHTML = "";
    const call = vi.fn().mockImplementation(async (id: string) => (id === "teacher.work.get" ? ok({ documentId: "d1", assignmentId: "a1" }) : { ok: false, status: 503, code: "unavailable" }));
    const host = await only(call as never);
    expect(host.querySelector("[data-testid=prigovor-stanje] [role=alert]")?.textContent).toBe(t.unavailable);
    act(() => root!.unmount()); document.body.innerHTML = "";
    const forbidden = await only(client([], { "teacher.assessment-objections.get": () => ({ ok: false, status: 403, code: "forbidden" }) }));
    expect(forbidden.querySelector("[data-testid=prigovor-stanje]")?.textContent).toBe(t.forbidden);
    act(() => root!.unmount()); document.body.innerHTML = "";
    const gone = await only(client([], { "teacher.work.get": () => ({ ok: false, status: 404, code: "not_found" }) }));
    expect(gone.querySelector("[data-testid=prigovor-stanje]")?.textContent).toBe(t.notFound);
    act(() => root!.unmount()); document.body.innerHTML = "";
    const end = vi.fn();
    await only(client([], { "teacher.work.get": () => ({ ok: false, status: 401, code: "unauthorized" }) }), null, end);
    expect(end).toHaveBeenCalled();
  });
});
