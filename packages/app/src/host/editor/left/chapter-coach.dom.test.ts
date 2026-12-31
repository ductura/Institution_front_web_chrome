// @vitest-environment jsdom
// Panel uređivača: the help under a chapter's row. The document and the deadlines hook are faked; all text is invented.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { coachHr as t, coachPoints } from "../assist/coach.hr";
import { loadNotes } from "../assist/work-notes";
import { ChapterCoach } from "./ChapterCoach";

const fake = vi.hoisted(() => ({ live: true, dues: {} as Record<string, string>, set: vi.fn(async () => "saved"), panel: vi.fn(), help: {
  chapters: [
    { id: "u", level: 2, number: "1", title: "Uvod", text: "Koliko ogledni mediji pišu o gradu?", words: 6, cites: 0, parentId: null, empty: false },
    { id: "z", level: 2, number: "2", title: "Zaključak", text: "Malo.", words: 1, cites: 1, parentId: null, empty: false },
  ], sourceLabels: { z: ["Oglednić (2020)"] } } }));
vi.mock("./use-chapter-dues", () => ({ useChapterDues: () => ({ state: "ready", dues: fake.dues, busy: false, set: fake.set }) }));
vi.mock("../../../../../../src/components/editor/LocalDocument.tsx", () => ({ useLocalEditor: () => ({ isDestroyed: false }), useLocalDocumentId: () => "dok-1" }));
vi.mock("../../../../../../src/components/editor/layout-prefs/open-panel.ts", () => ({ requestPanel: fake.panel }));
vi.mock("../chapter-length/use-chapter-targets", () => ({ useChapterTargets: () => new Map([["z", { min: 100, max: null }]]) }));
vi.mock("./use-left", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  // The paragraph notes (ParagraphNotes) read the document too; this fake has none.
  useEditorRead: (_e: unknown, read: unknown) => (String(read).includes("isEditable") ? fake.live : String(read).includes("selection") ? { list: [], here: null } : fake.help),
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("ChapterCoach", () => {
  let root: Root;
  let host: HTMLElement;
  beforeEach(() => { localStorage.clear(); fake.live = true; fake.dues = {}; fake.set.mockClear(); host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
  afterEach(() => { act(() => root.unmount()); host.remove(); });
  const show = (chapterId: string) => act(() => root.render(createElement(ChapterCoach, { workId: "rad-1", chapterId })));
  const button = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === name || b.getAttribute("aria-label") === name)!;
  const type = (input: HTMLInputElement, value: string) => act(() => { input.value = value; input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
  const status = () => host.querySelector("[role=status]")?.textContent;

  it("shows the points for the chapter's role and puts one into the chapter's tasks", () => {
    show("u");
    const point = coachPoints.uvod[1]!;
    expect(host.textContent).not.toContain(point.how);
    act(() => button(point.title).click());
    expect(host.textContent).toContain(point.how);
    act(() => button(t.toTask).click());
    expect(status()).toBe(t.added);
    expect(loadNotes(localStorage, "rad-1").todos.u?.[0]?.text).toBe(point.title);
    act(() => button(t.tabs.plan).click());
    act(() => button(t.remove(point.title)).click());
    expect(loadNotes(localStorage, "rad-1").todos.u).toEqual([]);
  });

  it("reminds the conclusion of the question asked in the introduction, and only there", () => {
    show("z");
    expect(host.querySelector("[data-coach-asked]")?.textContent).toContain("Koliko ogledni mediji pišu o gradu?");
    expect(host.textContent).toContain("1 od 100 riječi, 1 navod");
    show("u");
    expect(host.querySelector("[data-coach-asked]")).toBeNull();
  });

  it("collects a question for the consultation on this device", () => {
    show("u");
    act(() => button(t.consult).click());
    type(host.querySelector<HTMLInputElement>(`input[aria-label="${t.consultLabel}"]`)!, "Trebam li kraće razdoblje?");
    expect(status()).toBe(t.consultAdded);
    expect(loadNotes(localStorage, "rad-1").questions.u?.[0]?.text).toBe("Trebam li kraće razdoblje?");
  });

  it("saves a deadline on Enter and lists the cited sources with the way to Izvori", async () => {
    show("z");
    act(() => button(t.tabs.plan).click());
    await act(async () => { const day = host.querySelector<HTMLInputElement>('input[type="date"]')!; day.value = "2026-12-30"; day.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    expect(fake.set).toHaveBeenCalledWith("z", "2026-12-30");
    act(() => button(t.tabs.sources).click());
    expect(host.textContent).toContain("Oglednić (2020)");
    act(() => button(t.openSources).click());
    expect(fake.panel).toHaveBeenCalledWith("sources");
  });

  it("says the next step when the chapter has no citation", () => {
    show("u");
    act(() => button(t.tabs.sources).click());
    expect(host.textContent).toContain(`${t.noSources} ${t.noSourcesNext}`);
  });

  it("keeps the deadline when the date is left half typed, and removes it only on Ukloni rok", async () => {
    fake.dues = { z: "2026-12-30" };
    show("z");
    act(() => button(t.tabs.plan).click());
    const day = host.querySelector<HTMLInputElement>('input[type="date"]')!;
    act(() => { day.focus(); day.value = ""; day.blur(); });
    expect(day.value).toBe("2026-12-30");
    expect(fake.set).not.toHaveBeenCalled();
    await act(async () => button("Ukloni rok").click());
    expect(fake.set).toHaveBeenCalledWith("z", null);
  });

  it("says so when the device does not save, and keeps the focus after a task is removed", () => {
    show("u");
    act(() => button(coachPoints.uvod[1]!.title).click());
    const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
    act(() => button(t.toTask).click());
    expect(status()).toBe(t.notSaved);
    full.mockRestore();
    act(() => button(t.toTask).click());
    act(() => button(t.tabs.how).dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true })));
    expect(document.activeElement?.textContent).toBe(t.tabs.sources);
    act(() => button(t.tabs.plan).click());
    act(() => button(t.remove(coachPoints.uvod[1]!.title)).click());
    expect(document.activeElement?.getAttribute("role")).toBe("tabpanel");
  });

  it("offers no change to a reader", () => {
    fake.live = false;
    show("u");
    expect(host.querySelector<HTMLInputElement>('input[type="checkbox"]')!.disabled).toBe(true);
    for (const name of [t.consult, t.up, t.ask]) expect(button(name)).toBeUndefined();
  });
});
