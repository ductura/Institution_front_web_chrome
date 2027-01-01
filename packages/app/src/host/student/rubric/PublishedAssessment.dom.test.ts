// @vitest-environment jsdom
// NF-N-OBRAZ-STUD-WEB: the card in jsdom with a test double for the client. Invented texts only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { publishedAssessmentHr as t } from "./messages.hr";
import { selfCheckKey } from "./self-check";

// The date formatters read the person's region from the personal settings; no answer from the server here, so the
// defaults hold and the stubbed fetch below only sees the calls of the page itself.
vi.mock("../../settings/personal/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../settings/personal/store")>();
  const store = original.createPersonalStore({ read: async () => ({ kind: "unavailable" }), save: async () => ({ kind: "failed" }) }, null, null);
  return { ...original, personalStore: () => store };
});

const signIn = vi.hoisted(() => vi.fn());
const api = vi.hoisted(() => vi.fn());
vi.mock("@/client/api", () => ({ createApi: () => api, goToSignIn: signIn }));
const who = vi.hoisted(() => vi.fn());
vi.mock("../../../../../../src/components/editor/EditorPage.scope.ts", () => ({ readJournalScope: who }));
const { PublishedAssessment } = await import("./PublishedAssessment");
const { LocaleProvider } = await import("../../../i18n/LocaleProvider");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const LV = [{ label: "Slabo", descriptor: "" }, { label: "Dobro", descriptor: "Jasno." }, { label: "Odlično", descriptor: "Vrlo jasno." }];
const PUB = {
  id: "p1", rubricVersion: 2, selectedLevels: [{ criterionId: "t", level: 1 }, { criterionId: "a", level: 2 }], feedback: "Dobar rad.\nNastavite tako.",
  replaces: null, publishedAt: "2026-12-10T10:00:00.000Z",
  criteria: [{ id: "t", title: "Tema", levels: LV }, { id: "a", title: "Argument", levels: LV }],
};
let host: HTMLElement;
let root: Root;
beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); api.mockReset(); signIn.mockReset(); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const mount = async () => { await act(async () => { root.render(h(LocaleProvider, null, h(PublishedAssessment, { documentId: "dok-1", here: "/student/x" }))); }); };
const ok = (publication: unknown) => api.mockResolvedValue({ ok: true, status: 200, body: { publication } });

describe("PublishedAssessment", () => {
  it("before the publication it says so and shows no level", async () => {
    ok(null);
    await mount();
    expect(host.querySelector("[data-testid=assessment-state]")?.textContent).toBe(t.empty);
    expect(host.querySelector("[data-testid=assessment-level]")).toBeNull();
  });
  it("shows the levels (alphabetical), the explanation and the date of the publication", async () => {
    ok(PUB);
    await mount();
    expect([...host.querySelectorAll("[data-testid=assessment-level] > strong")].map((e) => e.textContent)).toEqual(["Argument", "Tema"]);
    expect(host.querySelector("[data-testid=assessment-level]")?.textContent).toContain("Razina 3 od 3: Odlično Vrlo jasno.");
    expect(host.querySelector("[data-testid=assessment-feedback]")?.textContent).toBe(PUB.feedback);
    expect(host.querySelector("[data-testid=assessment-published]")?.textContent).toMatch(/Objavljeno: 10\. 12\. 2026\./);
    expect(host.querySelector("[data-testid=assessment-corrected]")).toBeNull();
    expect(host.textContent).not.toMatch(/\bbod|%|zbroj|\bocjen/i);
  });
  it("a correction is marked as one", async () => {
    ok({ ...PUB, replaces: "p0" });
    await mount();
    expect(host.querySelector("[data-testid=assessment-corrected]")?.textContent).toBe(t.corrected);
  });
  it("an unavailable read shows an alert whose retry reads again; a 401 goes to sign-in; a 404 reads as gone", async () => {
    api.mockResolvedValueOnce({ ok: false, status: 503, code: "unavailable" });
    await mount();
    expect(host.querySelector("[data-testid=assessment-state] [role=alert]")?.textContent).toBe(t.unavailable);
    ok(PUB);
    await act(async () => { (host.querySelector("[data-testid=assessment-state] button") as HTMLButtonElement).click(); });
    expect(host.querySelectorAll("[data-testid=assessment-level]")).toHaveLength(2);
    api.mockResolvedValue({ ok: false, status: 401, code: "unauthorized" });
    await act(async () => { root.unmount(); root = createRoot(host); });
    await mount();
    expect(signIn).toHaveBeenCalledWith("/student/x");
    api.mockResolvedValue({ ok: false, status: 404, code: "not_found" });
    await act(async () => { root.unmount(); root = createRoot(host); });
    await mount();
    expect(host.querySelector("[data-testid=assessment-state]")?.textContent).toBe(t.gone);
  });
  it("a session that has already ended reads nothing and shows nothing; a signed-out answer shows nothing", async () => {
    ok(PUB);
    localStorage.setItem("ductus-session-ended", JSON.stringify(["t1"]));
    await act(async () => { root.render(h(LocaleProvider, null, h(PublishedAssessment, { documentId: "dok-1", here: "/student/x", session: { tag: "t1", at: 1 } }))); });
    expect(api).not.toHaveBeenCalled();
    expect(host.querySelector("[data-testid=assessment-level]")).toBeNull();
    expect(host.textContent).toBe("");
    localStorage.clear();
  });
  it("a new render of the page does not read the objections again, so typed text stays and no sign-in follows", async () => {
    const window = { publicationId: "p1", openUntil: "2099-01-01T00:00:00.000Z", open: true };
    let reads = 0;
    api.mockImplementation(async (operation: string) => {
      if (operation === "student.assessment-publication.get") return { ok: true, status: 200, body: { publication: PUB } };
      reads += 1;
      // The sign-in ends after the first read: a second one would send the student away mid-sentence.
      return reads === 1 ? { ok: true, status: 200, body: { window, objections: [] } } : { ok: false, status: 401, code: "unauthorized" };
    });
    await mount();
    const field = host.querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")!.set!.call(field, "Moj prigovor na procjenu");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await mount();
    await mount();
    expect(reads).toBe(1);
    expect(host.querySelector("textarea")).toBe(field);
    expect(field.value).toBe("Moj prigovor na procjenu");
    expect(signIn).not.toHaveBeenCalled();
  });
});

describe("PublishedAssessment with the student's self-check (OC-37)", () => {
  const A = "00000000-0000-4000-8000-0000000000a1";
  const open = async () => { await act(async () => { root.render(h(LocaleProvider, null, h(PublishedAssessment, { documentId: "dok-1", assignmentId: A, here: "/student/x" }))); }); await act(async () => {}); };
  beforeEach(() => { window.localStorage.clear(); who.mockReset(); who.mockResolvedValue({ kind: "scope", scope: "s" }); });
  const rows = () => [...host.querySelectorAll("[data-testid=assessment-level]")].map((li) => ({
    self: li.querySelector("[data-testid=assessment-self]")?.textContent ?? null,
    differs: li.querySelector("[data-testid=assessment-differs]") !== null,
  }));
  it("shows both beside each criterion, marks the disagreement and sends nothing", async () => {
    // "a" is level 3 of 3, "t" level 2 of 3: thinking both met disagrees only on "t".
    window.localStorage.setItem(selfCheckKey("s", A, 2), JSON.stringify({ "": { a: "ispunjeno", t: "ispunjeno" } }));
    ok(PUB);
    await open();
    expect(rows()).toEqual([
      { self: "Vaša samoprovjera: označeno kao ispunjeno.", differs: false },
      { self: `Vaša samoprovjera: označeno kao ispunjeno. ${t.differs}`, differs: true },
    ]);
    // Nothing new is asked of the server because of the note, and none of it travels.
    const asked = api.mock.calls.map((c) => c[0]).sort();
    expect(JSON.stringify(api.mock.calls)).not.toContain("ispunjeno");
    await act(async () => root.unmount());
    root = createRoot(host);
    api.mockClear();
    await mount();
    await act(async () => {});
    expect(api.mock.calls.map((c) => c[0]).sort()).toEqual(asked);
  });
  it("marks a doubt the teacher answered with the highest level, and says what was not marked", async () => {
    window.localStorage.setItem(selfCheckKey("s", A, 2), JSON.stringify({ "": { a: "nesigurno" } }));
    ok(PUB);
    await open();
    expect(rows()).toEqual([
      { self: `Vaša samoprovjera: označeno kao nesigurno. ${t.differs}`, differs: true },
      { self: "Vaša samoprovjera: nije označeno.", differs: false },
    ]);
  });
  it("shows nothing of it without marks, for another rubric version or without a signed-in scope", async () => {
    window.localStorage.setItem(selfCheckKey("s", A, 1), JSON.stringify({ "": { a: "radim" } }));
    ok(PUB);
    await open();
    expect(host.querySelector("[data-testid=assessment-self]")).toBeNull();
    window.localStorage.setItem(selfCheckKey("s", A, 2), JSON.stringify({ "": { a: "radim" } }));
    who.mockResolvedValue({ kind: "unavailable", offline: true });
    await act(async () => root.unmount());
    root = createRoot(host);
    await open();
    expect(host.querySelector("[data-testid=assessment-level]")).not.toBeNull();
    expect(host.querySelector("[data-testid=assessment-self]")).toBeNull();
  });
});
