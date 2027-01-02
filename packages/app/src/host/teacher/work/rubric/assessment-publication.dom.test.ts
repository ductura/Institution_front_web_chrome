// @vitest-environment jsdom
// NF-N-OBRAZ-WEB: the publication card inside the marks card. Invented work and rubric only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { shownFixture } from "../shown-submission.fixture";
import { shownSubmissionHr as shownText } from "../shown-submission.messages.hr";
import { assessmentPublicationHr as t } from "./messages.hr";
import { RubricMarks } from "./RubricMarks";
import type { Call } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

const LEVELS = [0, 1, 2].map((i) => ({ label: `Razina ${i + 1}`, descriptor: "" }));
const ok = (body: unknown) => ({ ok: true, status: 200, body });
const PUBLISHED_AT = "2026-12-13T10:00:00.000Z";
const client = (over: Record<string, (input: { body?: unknown }) => unknown> = {}) => {
  const table: Record<string, (input: { body?: unknown }) => unknown> = {
    "teacher.work.get": () => ok({ documentId: "d1", assignmentId: "a1" }),
    "teacher.assignment-rubric.get": () => ok({ version: 1, criteria: [{ id: "k1", title: "Struktura", levels: LEVELS }, { id: "k2", title: "Argument", levels: LEVELS }] }),
    "teacher.work-rubric.get": () => ok({ rubricVersion: 1, marks: [{ criterionId: "k1", level: 2, note: "SAMO-ZA-MENE" }, { criterionId: "k2", level: 0, note: null }] }),
    "teacher.assessment-publication.post": ({ body }) => ok({ id: "p1", replaces: null, publishedAt: PUBLISHED_AT, ...(body as object) }),
    ...over,
  };
  return vi.fn(async (id: string, input: { body?: unknown }) => table[id]!(input)) as unknown as Call & ReturnType<typeof vi.fn>;
};

describe("AssessmentPublication", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; sessionStorage.clear(); });
  const settle = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };
  const show = async (call: Call, submission: ReturnType<typeof shownFixture>) => {
    act(() => root!.render(h(RubricMarks, { documentId: "d1", call, submission })));
    await settle();
  };
  const mount = async (call: Call, submission = shownFixture()) => {
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await show(call, submission);
    return host;
  };
  const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === label);
  const tick = (label: string) => [...document.querySelectorAll<HTMLInputElement>("input[type=checkbox]")].find((i) => i.closest("label")?.textContent === label)!;
  const type = async (el: HTMLTextAreaElement, value: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const textArea = () => [...document.querySelectorAll("label")].find((l) => l.textContent?.startsWith("Obrazloženje za studenta"))!.parentElement!.querySelector("textarea")!;

  it("keeps the private note apart, asks for confirmation and shows 'Objavljeno' only after the server answers", async () => {
    const call = client();
    const host = await mount(call);
    expect(host.textContent).toContain("student je ne vidi");
    expect(button("Objavi")!.disabled).toBe(true);
    await act(async () => { tick("Struktura: Razina 3").click(); });
    await type(textArea(), "Jasan argument.");
    await act(async () => { button("Objavi")!.click(); });
    expect(call.mock.calls.some((c) => c[0] === "teacher.assessment-publication.post")).toBe(false);
    expect(document.querySelector("[data-testid=objava-razine]")!.textContent).toBe("Struktura: Razina 3");
    expect(document.querySelector("[data-testid=objava-tekst]")!.textContent).toBe("Jasan argument.");
    expect(host.textContent).not.toContain("Objavljeno");
    await act(async () => { button("Objavi studentu")!.click(); });
    await settle();
    const post = call.mock.calls.find((c) => c[0] === "teacher.assessment-publication.post")!;
    expect(post[1]).toMatchObject({ params: { documentId: "d1" }, body: { rubricVersion: 1, selectedLevels: [{ criterionId: "k1", level: 2 }], feedback: "Jasan argument.", expectedSubmissionId: null } });
    expect(JSON.stringify(post[1])).not.toContain("SAMO-ZA-MENE");
    expect(host.querySelector("[data-testid=objava-stanje]")!.textContent).toMatch(/^Objavljeno 13\.\s*12\.\s*2026/);
    expect(button("Objavi ispravak")).toBeDefined();
    expect(host.textContent).toContain("nova objava");
  });

  it("OC-26: keeps what was written and not published through a reload, and drops it when it is published or discarded", async () => {
    await mount(client());
    await act(async () => { tick("Struktura: Razina 3").click(); });
    await type(textArea(), "Jasan argument.");
    const reload = async (call = client()) => { act(() => root!.unmount()); document.body.innerHTML = ""; return mount(call); };

    let host = await reload();
    expect(host.textContent).toContain(t.restored);
    expect(textArea().value).toBe("Jasan argument.");
    expect(tick("Struktura: Razina 3").checked).toBe(true);
    await act(async () => { button(t.discard)!.click(); });
    expect(textArea().value).toBe("");
    host = await reload();
    expect(host.textContent).not.toContain(t.restored);

    await type(textArea(), "Drugi tekst.");
    await act(async () => { button("Objavi")!.click(); });
    await act(async () => { button("Objavi studentu")!.click(); });
    await settle();
    host = await reload();
    expect(host.textContent).not.toContain(t.restored);
    expect(textArea().value).toBe("");
  });

  it("does not claim a publication when the server fails or answers something else", async () => {
    const host = await mount(client({ "teacher.assessment-publication.post": () => ({ ok: false, status: 503, code: "unavailable" }) }));
    await act(async () => { tick("Argument: Razina 1").click(); });
    await act(async () => { button("Objavi")!.click(); });
    await act(async () => { button("Objavi studentu")!.click(); });
    await settle();
    expect(host.querySelector("[data-testid=objava-stanje]")).toBeNull();
    expect(host.querySelector("[role=alert]")?.textContent).toContain("Nije potvrđeno je li objava zapisana");
  });

  it.each([
    [422, "Nije poznato je li prethodna objava provedena."],
    [409, "Nije potvrđeno je li objava zapisana"],
  ])("a %i after a lost answer also says that the earlier outcome is unknown", async (refused, said) => {
    let attempts = 0;
    const host = await mount(client({ "teacher.assessment-publication.post": () => ({ ok: false, status: (attempts += 1) === 1 ? 503 : refused, code: "x" }) }));
    await act(async () => { tick("Argument: Razina 1").click(); });
    await act(async () => { button("Objavi")!.click(); });
    await act(async () => { button("Objavi studentu")!.click(); });
    await settle();
    await act(async () => { button("Objavi")!.click(); });
    await act(async () => { button("Objavi studentu")!.click(); });
    await settle();
    expect(attempts).toBe(2);
    expect(host.querySelector("[role=alert]")?.textContent).toContain(said);
  });

  it("a text over the limit is refused with a message and nothing is sent", async () => {
    const host = await mount(client());
    await type(textArea(), "a".repeat(2001));
    expect(host.textContent).toContain("najviše 2000 znakova");
    expect(button("Objavi")!.disabled).toBe(true);
  });

  const POST = "teacher.assessment-publication.post";
  const bodies = (call: Call & ReturnType<typeof vi.fn>) => call.mock.calls.filter((c) => c[0] === POST).map((c) => (c[1] as { body: object }).body);
  const send = async () => {
    await act(async () => { button("Objavi")!.click(); });
    await act(async () => { button("Objavi studentu")!.click(); });
    await settle();
  };

  it("keeps a published assessment with its submission when the same work gets another one", async () => {
    const call = client();
    const first = shownFixture({ kind: "ready", id: "s1" });
    const host = await mount(call, first);
    await act(async () => { tick("Struktura: Razina 3").click(); });
    await type(textArea(), "Prva predaja.");
    await send();
    expect(button(t.correct)).toBeDefined();
    expect(textArea().value).toBe("Prva predaja.");

    await show(call, shownFixture({ kind: "checking" }));
    expect(host.querySelector("[data-testid=objava-stanje]")).toBeNull();
    await show(call, first);
    expect(host.querySelector("[data-testid=objava-stanje]")).not.toBeNull();
    expect(tick("Struktura: Razina 3").checked).toBe(true);
    await show(call, shownFixture({ kind: "ready", id: "s2" }));
    expect(host.querySelector("[data-testid=objava-stanje]")).toBeNull();
    expect(textArea().value).toBe("");
    expect(tick("Struktura: Razina 3").checked).toBe(false);
    expect(button(t.publish)?.disabled).toBe(true);
    await type(textArea(), "Druga predaja.");
    await send();
    expect(bodies(call)).toMatchObject([
      { expectedSubmissionId: "s1", feedback: "Prva predaja." },
      { expectedSubmissionId: "s2", feedback: "Druga predaja.", selectedLevels: [] },
    ]);
  });

  it("does not apply a late success for the first submission to the one now shown", async () => {
    let finish!: () => void;
    const call = client({ [POST]: ({ body }) => new Promise(resolve => {
      finish = () => resolve(ok({ id: "p1", replaces: null, publishedAt: PUBLISHED_AT, ...(body as object) }));
    }) });
    const first = shownFixture({ kind: "ready", id: "s1" });
    const host = await mount(call, first);
    await type(textArea(), "Samo za prvu predaju.");
    await send();
    expect(bodies(call)).toMatchObject([{ expectedSubmissionId: "s1" }]);
    expect(host.textContent).toContain(t.working);
    await show(call, shownFixture({ kind: "ready", id: "s2" }));
    await act(async () => { finish(); });
    await settle();
    expect(host.textContent).not.toContain(t.working);
    expect(host.querySelector("[data-testid=objava-stanje]")).toBeNull();
    expect(textArea().value).toBe("");
    expect(button(t.publish)?.disabled).toBe(true);
    await show(call, first);
    expect(host.querySelector("[data-testid=objava-stanje]")).not.toBeNull();
    expect(textArea().value).toBe("Samo za prvu predaju.");
    expect(bodies(call)).toHaveLength(1);
  });

  it("keeps an unfinished correction bound to its original submission until explicitly transferred", async () => {
    const call = client();
    const host = await mount(call, shownFixture({ kind: "ready", id: "s1" }));
    await type(textArea(), "Prva predaja.");
    await send();
    await type(textArea(), "Ispravak za pregled.");
    await show(call, shownFixture({ kind: "ready", id: "s2" }));
    expect(host.querySelector("[data-testid=objava-stanje]")).toBeNull();
    expect(textArea().value).toBe("Ispravak za pregled.");
    expect(button(t.publish)?.disabled).toBe(true);
    expect(bodies(call)).toHaveLength(1);
    await act(async () => { button(shownText.useInput)!.click(); });
    await send();
    expect(bodies(call)[1]).toMatchObject({ expectedSubmissionId: "s2", feedback: "Ispravak za pregled." });
  });

  it("ARH-C1: a newer submission refuses the publication, keeps the text and is sent only once it was shown", async () => {
    let refuse = true;
    const call = client({ [POST]: ({ body }) => refuse ? { ok: false, status: 409, code: "conflict" } : ok({ id: "p1", replaces: null, publishedAt: PUBLISHED_AT, ...(body as object) }) });
    const newer = async () => ({ kind: "submission", id: "s2", revision: 2 }) as const;
    const host = await mount(call, shownFixture({ kind: "ready", id: "s1" }, newer));
    await act(async () => { tick("Struktura: Razina 3").click(); });
    await type(textArea(), "Jasan argument.");
    await send();
    expect(bodies(call)).toMatchObject([{ expectedSubmissionId: "s1" }]);
    await show(call, shownFixture({ kind: "other", id: "s2" }, newer));
    expect(host.textContent).toContain(shownText.new);
    expect(textArea().value).toBe("Jasan argument.");
    expect(tick("Struktura: Razina 3").checked).toBe(true);
    expect(button("Objavi")!.disabled).toBe(true);
    refuse = false;
    await show(call, shownFixture({ kind: "ready", id: "s2" }));
    expect(button("Objavi")!.disabled).toBe(true);
    await act(async () => { button(shownText.useInput)!.click(); });
    await send();
    expect(bodies(call)[1]).toMatchObject({ expectedSubmissionId: "s2", feedback: "Jasan argument." });
    expect(host.querySelector("[data-testid=objava-stanje]")).not.toBeNull();
  });

  it("ARH-C1: a refusal with the same submission on screen reads as a changed rubric, and the text stays", async () => {
    const call = client({ [POST]: () => ({ ok: false, status: 409, code: "conflict" }) });
    const host = await mount(call, shownFixture({ kind: "ready", id: "s1" }));
    await type(textArea(), "Jasan argument.");
    await send();
    expect(host.querySelector("[role=alert]")?.textContent).toContain(t.conflict);
    expect(textArea().value).toBe("Jasan argument.");
  });

  it("adds the guided form, keeps free text and leaves out the parts nobody wrote", async () => {
    const call = client();
    await mount(call, shownFixture({ kind: "ready", id: "s1" }));
    await act(async () => { button(t.addTemplate)!.click(); });
    expect(textArea().value).toBe("Što je dobro:\n\nŠto nedostaje:\n\nSljedeći put:\n");
    expect(button(t.addTemplate)).toBeUndefined();
    await type(textArea(), "Što je dobro:\nJasan uvod.\nŠto nedostaje:\n\nSljedeći put:\nNavedi izvore.");
    await send();
    expect(bodies(call)).toMatchObject([{ feedback: "Što je dobro:\nJasan uvod.\n\nSljedeći put:\nNavedi izvore." }]);
  });

  const field = (label: string) => [...document.querySelectorAll("label")].find((l) => l.textContent?.startsWith(label))!.parentElement!.querySelector("textarea")!;

  it("OC-133, OC-8: a text goes with its criterion, 'does not apply' needs a reason and an empty field is left out", async () => {
    const call = client();
    const host = await mount(call);
    await act(async () => { tick("Struktura: Razina 3").click(); });
    await act(async () => { tick(t.notApplicable("Struktura")).click(); });
    expect(tick("Struktura: Razina 3")).toBeUndefined();
    expect(host.querySelector("[data-testid=objava-bez-razloga]")!.textContent).toBe(t.reasonNeeded("Struktura"));
    expect(button(t.publish)!.disabled).toBe(true);
    await type(field(t.reasonLabel("Struktura")), "  Rad nema poglavlja.  ");
    await type(field(t.explanationLabel("Argument")), "   ");
    await act(async () => { button(t.publish)!.click(); });
    expect(document.querySelector("[data-testid=objava-po-kriteriju]")!.textContent).toBe("Struktura (nije primjenjivo): Rad nema poglavlja.");
    expect(document.querySelector("[data-testid=objava-neocijenjeni]")!.textContent).toBe(t.confirmUnassessed("Argument"));
    await act(async () => { button(t.confirmSend)!.click(); });
    await settle();
    expect(bodies(call)).toMatchObject([{
      selectedLevels: [], feedback: null, unassessedConfirmed: true,
      criterionExplanations: [{ criterionId: "k1", explanation: "Rad nema poglavlja.", notApplicable: true }],
    }]);
    expect(host.querySelector("[data-testid=objava-stanje]")).not.toBeNull();
    expect(field(t.reasonLabel("Struktura")).value).toBe("Rad nema poglavlja.");
  });

  it("OC-8: with every criterion assessed nothing is left to confirm", async () => {
    const call = client();
    await mount(call);
    await act(async () => { tick("Struktura: Razina 3").click(); });
    await act(async () => { tick("Argument: Razina 1").click(); });
    await act(async () => { button(t.publish)!.click(); });
    expect(document.querySelector("[data-testid=objava-neocijenjeni]")).toBeNull();
    await act(async () => { button(t.confirmSend)!.click(); });
    await settle();
    expect(bodies(call)[0]).toMatchObject({ unassessedConfirmed: false });
    expect(bodies(call)[0]).not.toHaveProperty("criterionExplanations");
  });
});
