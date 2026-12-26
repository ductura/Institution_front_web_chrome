// @vitest-environment jsdom
// WEB-V18-UPITNIK-ISPUNJAVANJE: the page mounted in jsdom with a test double for the client. Invented texts only.
import { besideRetry } from "@ductura/ui";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { questionnaireText as t } from "./messages.hr";

const signIn = vi.hoisted(() => vi.fn());
vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("@/client/api", () => ({ createApi: vi.fn(), goToSignIn: signIn }));
const { default: QuestionnairePage } = await import("./QuestionnairePage");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Answer = { ok: true; status: number; body: unknown } | { ok: false; status: number; code: string };
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const COURSE = "33333333-3333-4333-8333-333333333333";
const ROW_A = { id: A, courseId: COURSE, title: "Navike kompostiranja", participated: false };
const ROW_B = { id: B, courseId: COURSE, title: "Navike recikliranja", participated: true };
const FORM = {
  ...ROW_A,
  questions: [
    { id: "q1", order: 1, kind: "single", text: "Kompostirate li?", options: [{ code: "da", label: "Da" }, { code: "ne", label: "Ne" }], scale: null },
    { id: "q2", order: 2, kind: "text", text: "Komentar", options: null, scale: null },
  ],
};
const ok = (body: unknown, status = 200): Answer => ({ ok: true, status, body });
const fail = (status: number, code: string): Answer => ({ ok: false, status, code });

function apiOf(routes: Record<string, (n: number) => Answer>) {
  const calls: { id: string; input: { body?: unknown; params?: unknown } }[] = [];
  const counts: Record<string, number> = {};
  const fn = vi.fn(async (id: string, input: { body?: unknown }) => {
    calls.push({ id, input });
    counts[id] = (counts[id] ?? 0) + 1;
    // A test that says nothing about published results gets none.
    const route = routes[id] ?? (id === "student.questionnaire-results.list.get" ? () => ok({ questionnaires: [] }) : undefined);
    return route!(counts[id]!);
  });
  return { calls, call: () => fn as never };
}

describe("QuestionnairePage in the browser", () => {
  let root: Root | undefined;
  let host: HTMLDivElement;
  beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); signIn.mockClear(); });
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const render = async (call: () => never) => {
    act(() => root?.unmount());
    root = createRoot(host);
    await act(async () => { root?.render(h(QuestionnairePage, { call })); });
  };
  const text = () => host.textContent ?? "";
  const button = (label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === label || b.getAttribute("aria-label") === label)!;
  /** A row of the list, by its title: its name is the text it shows. */
  const rowOf = (title: string) => [...host.querySelectorAll<HTMLButtonElement>("[data-testid=questionnaire] button")].find((b) => b.querySelector("strong")?.textContent === title)!;
  const click = async (el: Element) => { await act(async () => { (el as HTMLElement).click(); }); };
  /** The row picks the questionnaire, the gold button beside it opens the form. */
  const fillIn = async (title: string) => { await click(rowOf(title)); await click(button(t.fillAria.replace("{title}", title))); };
  const pick = async (value: string) => { await click(host.querySelector(`input[type=radio][value="${value}"]`)!); };
  const press = async () => { await act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); }); };
  /** Through the review to the server: the first press shows the answers, the next one sends them. */
  const submit = async () => {
    if (!text().includes(t.reviewTitle)) { await press(); if (!text().includes(t.reviewTitle)) return; }
    await press();
  };

  it("focuses the requested row after loading and reports closed links without requesting a form", async () => {
    const original = window.location.href;
    const api = apiOf({ "student.questionnaires.get": () => ok({ questionnaires: [ROW_B, ROW_A] }) });
    try {
      history.replaceState(null, "", "#upitnik-" + A);
      await render(api.call);
      expect(document.activeElement?.id).toBe("upitnik-" + A);
      expect(host.querySelector("[data-from-notification]")?.textContent).toContain(ROW_A.title);
      history.replaceState(null, "", "#upitnik-" + B);
      await act(async () => { window.dispatchEvent(new Event("hashchange")); });
      expect(document.activeElement?.id).toBe("upitnik-" + B);
      history.replaceState(null, "", "#upitnik-" + COURSE);
      await act(async () => { window.dispatchEvent(new Event("hashchange")); });
      expect(text()).toContain(t.noLongerOpen);
      expect(api.calls.map(c => c.id)).toEqual(["student.questionnaires.get", "student.questionnaire-results.list.get"]);
    } finally { history.replaceState(null, "", original); }
  });

  it("keeps the anonymity notice with the questionnaire in every state of filling it in", async () => {
    const api = apiOf({ "student.questionnaires.get": () => ok({ questionnaires: [ROW_A] }), "student.questionnaire.get": (n) => (n === 1 ? fail(503, "unavailable") : ok(FORM)) });
    await render(api.call);
    const notes = () => [...host.querySelectorAll("[role=note]")].map((e) => e.textContent);
    expect(notes()).toEqual([t.anonymityNotice]);
    await fillIn(ROW_A.title);
    expect(notes()).toEqual([t.anonymityNotice]);
    await click(button(t.retry));
    expect(notes()).toEqual([t.anonymityNotice]);
    await pick("da");
    await press();
    expect(text()).toContain(t.reviewTitle);
    expect(notes()).toEqual([t.anonymityNotice]);
  });

  it("a row only picks the questionnaire; one button fills it in and an open form keeps its answers", async () => {
    const other = { ...ROW_A, id: COURSE, title: "Drugi upitnik" };
    const { call, calls } = apiOf({ "student.questionnaires.get": () => ok({ questionnaires: [ROW_A, other] }), "student.questionnaire.get": () => ok(FORM) });
    await render(call);
    await click(rowOf(other.title));
    expect(calls.map((c) => c.id)).not.toContain("student.questionnaire.get");
    expect(document.activeElement?.textContent).toBe(other.title);
    expect(rowOf(other.title).getAttribute("aria-expanded")).toBe("true");
    expect([...host.querySelectorAll("button")].filter((b) => b.textContent === t.fill)).toHaveLength(1);
    await click(button(t.fillAria.replace("{title}", other.title)));
    await pick("da");
    await click(rowOf(other.title));
    expect(host.querySelector<HTMLInputElement>('input[value="da"]')!.checked).toBe(true);
  });

  it("an error is not an empty list, and an empty list says so", async () => {
    await render(apiOf({ "student.questionnaires.get": () => fail(503, "unavailable") }).call);
    expect(text()).toContain(besideRetry(t.unavailable));
    expect(text()).not.toContain(t.noQuestionnaires.title);
    await render(apiOf({ "student.questionnaires.get": () => ok({ questionnaires: [] }) }).call);
    expect(text()).toContain(t.noQuestionnaires.title);
  });

  it("sends the user to sign-in on 401", async () => {
    await render(apiOf({ "student.questionnaires.get": () => fail(401, "unauthorized") }).call);
    expect(signIn).toHaveBeenCalled();
  });

  it("marks a filled questionnaire and offers no form for it", async () => {
    await render(apiOf({ "student.questionnaires.get": () => ok({ questionnaires: [ROW_B] }) }).call);
    expect(text()).toContain(t.filled);
    expect(button(t.fillAria.replace("{title}", ROW_B.title))).toBeUndefined();
    expect(rowOf(ROW_B.title)).toBeUndefined();
  });

  it("shows the answers for review before sending, and lets the student go back to them (STE-UPI-1)", async () => {
    const { call, calls } = apiOf({
      "student.questionnaires.get": () => ok({ questionnaires: [ROW_A] }),
      "student.questionnaire.get": () => ok(FORM),
      "student.questionnaire-responses.post": () => ok(undefined, 204),
    });
    await render(call);
    await fillIn(ROW_A.title);
    await pick("da");
    await press();
    expect(text()).toContain(t.reviewTitle);
    expect([...host.querySelectorAll("dd")].map((d) => d.textContent)).toEqual(["Da", t.noAnswer]);
    expect(calls.map((c) => c.id)).not.toContain("student.questionnaire-responses.post");
    await click(button(t.edit));
    expect(host.querySelector<HTMLInputElement>('input[value="da"]')!.checked).toBe(true);
    await press();
    await press();
    expect(calls.filter((c) => c.id === "student.questionnaire-responses.post")).toHaveLength(1);
  });

  it("shows success only after the server's answer, and posts the typed sheet", async () => {
    let filled = false;
    const { call, calls } = apiOf({
      "student.questionnaires.get": () => ok({ questionnaires: [{ ...ROW_A, participated: filled }] }),
      "student.questionnaire.get": () => ok(FORM),
      "student.questionnaire-responses.post": () => { filled = true; return ok(undefined, 204); },
    });
    await render(call);
    await fillIn(ROW_A.title);
    await pick("da");
    expect(text()).not.toContain(t.saved);
    await submit();
    expect(calls.find((c) => c.id === "student.questionnaire-responses.post")!.input).toMatchObject({ params: { id: A }, body: { answers: [{ questionId: "q1", value: "da" }] } });
    expect(text()).toContain(t.saved);
    expect(text()).toContain(t.filled);
    expect(host.querySelector("form")).toBeNull();
  });

  it("an empty sheet is refused on the page and never sent", async () => {
    const { call, calls } = apiOf({
      "student.questionnaires.get": () => ok({ questionnaires: [ROW_A] }), "student.questionnaire.get": () => ok(FORM),
      "student.questionnaire-responses.post": () => ok(undefined, 204),
    });
    await render(call);
    await fillIn(ROW_A.title);
    await submit();
    expect(text()).toContain(t.errors.none);
    expect(calls.some((c) => c.id === "student.questionnaire-responses.post")).toBe(false);
    expect(text()).not.toContain(t.saved);
  });

  it("a second sheet (409) is not a success: it says already filled and reloads the list", async () => {
    const { call } = apiOf({
      "student.questionnaires.get": (n) => ok({ questionnaires: [{ ...ROW_A, participated: n > 1 }] }), "student.questionnaire.get": () => ok(FORM),
      "student.questionnaire-responses.post": () => fail(409, "conflict"),
    });
    await render(call);
    await fillIn(ROW_A.title);
    await pick("ne");
    await submit();
    expect(text()).toContain(t.conflict);
    expect(text()).not.toContain(t.saved);
    expect(text()).toContain(t.filled);
  });

  it("a closed questionnaire (404 on the form) is gone, not an empty form", async () => {
    const { call } = apiOf({ "student.questionnaires.get": () => ok({ questionnaires: [ROW_A] }), "student.questionnaire.get": () => fail(404, "not_found") });
    await render(call);
    await fillIn(ROW_A.title);
    expect(text()).toContain(t.gone);
    expect(host.querySelector("form")).toBeNull();
  });

  it("a lost answer is unknown: no success, the form stays and can send again", async () => {
    const { call } = apiOf({
      "student.questionnaires.get": () => ok({ questionnaires: [ROW_A] }), "student.questionnaire.get": () => ok(FORM),
      "student.questionnaire-responses.post": () => fail(503, "unavailable"),
    });
    await render(call);
    await fillIn(ROW_A.title);
    await pick("da");
    await submit();
    expect(text()).toContain(t.unknown);
    expect(text()).not.toContain(t.saved);
    expect(host.querySelector("form")).not.toBeNull();
  });

  it("a lost answer that the server did keep is shown as saved after the re-read", async () => {
    const { call } = apiOf({
      "student.questionnaires.get": (n) => ok({ questionnaires: [{ ...ROW_A, participated: n > 1 }] }), "student.questionnaire.get": () => ok(FORM),
      "student.questionnaire-responses.post": () => fail(503, "unavailable"),
    });
    await render(call);
    await fillIn(ROW_A.title);
    await pick("da");
    await submit();
    expect(text()).toContain(t.saved);
    expect(host.querySelector("form")).toBeNull();
  });

  it("keeps the typed answers when the sheet and the re-read both fail", async () => {
    const { call } = apiOf({
      "student.questionnaires.get": (n) => (n === 1 ? ok({ questionnaires: [ROW_A] }) : fail(503, "unavailable")), "student.questionnaire.get": () => ok(FORM),
      "student.questionnaire-responses.post": () => fail(503, "unavailable"),
    });
    await render(call);
    await fillIn(ROW_A.title);
    await pick("da");
    await submit();
    expect(text()).toContain(t.unknown);
    await click(button(t.edit));
    expect((host.querySelector('input[type=radio][value="da"]') as HTMLInputElement).checked).toBe(true);
  });

  const DONE = { id: B, courseId: COURSE, title: "Navike recikliranja", publishedOn: "2026-12-05" };
  const RESULTS = {
    ...DONE, responseCount: 12,
    questions: [
      { id: "q2", order: 2, kind: "text", text: "Komentar", answerCount: 9, options: null, steps: null, mean: null },
      { id: "q1", order: 1, kind: "single", text: "Kompostirate li?", answerCount: 12, options: [{ code: "da", label: "Da", count: 7 }, { code: "ne", label: "Ne", count: 5 }], steps: null, mean: null },
      { id: "q3", order: 3, kind: "scale", text: "Koliko često?", answerCount: 11, options: null, steps: null, mean: null },
      { id: "q4", order: 4, kind: "number", text: "Koliko kanti imate?", answerCount: null, options: null, steps: null, mean: null },
      { id: "q5", order: 5, kind: "scale", text: "Koliko je teško?", answerCount: 12, options: null, steps: [{ value: 1, count: 0 }, { value: 2, count: 12 - 5 }, { value: 3, count: 5 }], mean: 2.4166 },
    ],
  };
  const LIST = "student.questionnaire-results.list.get";
  const ONE = "student.questionnaire-results.get";
  const published = () => [...host.querySelectorAll<HTMLButtonElement>("[data-testid=published] button")];
  const totals = () => [...host.querySelectorAll("[data-testid=total]")].map((e) => e.textContent ?? "");

  it("shows published totals in the author's order and says what is not shown, without a reason", async () => {
    await render(apiOf({ "student.questionnaires.get": () => ok({ questionnaires: [] }), [LIST]: () => ok({ questionnaires: [DONE] }), [ONE]: () => ok(RESULTS) }).call);
    expect(published()[0]!.textContent).toContain(t.results.published.replace("{date}", "5. 12. 2026."));
    await click(published()[0]!);
    // The notice is about filling in, so it does not stand above results.
    expect(host.querySelector("[role=note]")).toBeNull();
    expect(text()).toContain("Ispunilo: 12");
    expect([...host.querySelectorAll<HTMLElement>("[data-testid=total] i")].slice(0, 2).map((e) => Math.round(parseFloat(e.style.width)))).toEqual([100, 71]);
    const [single, open, scale, number, shown] = totals();
    expect(single).toContain("Da7Ne5");
    expect(open).toContain(t.results.textHidden);
    expect(open).toContain(t.results.answers.replace("{n}", "9"));
    expect(scale).toContain(t.results.countsHidden);
    expect(scale).toContain(t.results.meanHidden);
    expect(number).toContain(t.results.answersHidden);
    expect(number).toContain(t.results.meanHidden);
    expect(shown).toContain("102735");
    expect(shown).toContain(t.results.mean.replace("{value}", "2,42"));
    await click(button(t.results.close));
    expect(totals()).toEqual([]);
  });

  it("keeps the open questionnaires when the results list fails, and asks again", async () => {
    await render(apiOf({ "student.questionnaires.get": () => ok({ questionnaires: [ROW_A] }), [LIST]: (n) => (n === 1 ? fail(503, "unavailable") : ok({ questionnaires: [] })) }).call);
    expect(text()).toContain(besideRetry(t.results.unavailable));
    expect(text()).not.toContain(t.results.none);
    expect(rowOf(ROW_A.title)).toBeDefined();
    await click(button(t.retry));
    expect(text()).toContain(t.results.none);
  });

  it("says the results are loading, then that one result failed, and reads it again on request", async () => {
    let release: (a: Answer) => void = () => {};
    const api = apiOf({ "student.questionnaires.get": () => ok({ questionnaires: [] }), [LIST]: () => ok({ questionnaires: [DONE] }), [ONE]: (n) => (n === 1 ? new Promise<Answer>((r) => { release = r; }) : ok(RESULTS)) as Answer });
    await render(api.call);
    await click(published()[0]!);
    expect(text()).toContain(t.results.loading);
    await act(async () => { release(fail(503, "unavailable")); });
    expect(text()).toContain(besideRetry(t.results.unavailable));
    await click(button(t.retry));
    expect(totals()).toHaveLength(5);
  });

  it("drops results the server no longer gives and reads the list again", async () => {
    const api = apiOf({ "student.questionnaires.get": () => ok({ questionnaires: [ROW_A] }), [LIST]: (n) => ok({ questionnaires: n === 1 ? [DONE] : [] }), [ONE]: () => fail(404, "not_found") });
    await render(api.call);
    await click(published()[0]!);
    expect(text()).toContain(t.results.gone);
    expect(published()).toEqual([]);
    expect(text()).toContain(t.results.none);
  });

  it("says before the first question that a teacher can download single answers without names", async () => {
    await render(apiOf({ "student.questionnaires.get": () => ok({ questionnaires: [ROW_A] }), "student.questionnaire.get": () => ok(FORM) }).call);
    await fillIn(ROW_A.title);
    const note = host.querySelector("[role=note]")!;
    expect(note.textContent).toContain("Kad ima najmanje pet odgovora, nastavnik može preuzeti pojedinačne odgovore bez imena.");
    expect(note.textContent).toContain("U maloj skupini po odgovorima se ipak može naslutiti čiji su.");
    expect(note.compareDocumentPosition(host.querySelector("[data-testid=question]")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // Last: its two submits overlap in act(), which leaves React's queue unusable for a test after it.
  it("locks the fill buttons while a sheet is on the way", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const calls: string[] = [];
    const fn = vi.fn(async (id: string) => {
      calls.push(id);
      if (id === "student.questionnaires.get") return ok({ questionnaires: [ROW_A, { ...ROW_A, id: B, title: "Drugi upitnik" }] });
      if (id === "student.questionnaire.get") return ok(FORM);
      if (id === "student.questionnaire-results.list.get") return ok({ questionnaires: [] });
      await gate;
      return ok(undefined, 204);
    });
    await render((() => fn) as never);
    await fillIn(ROW_A.title);
    await pick("da");
    await press();
    const sending = press();
    await act(async () => { await Promise.resolve(); });
    expect(rowOf("Drugi upitnik").disabled).toBe(true);
    await act(async () => { release(); await sending; });
  });
});
