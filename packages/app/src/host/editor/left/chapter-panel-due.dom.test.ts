// @vitest-environment jsdom
// ED-CIJELI B103: the chapter sheet shows the chapter's deadline (or "nije postavljen") and sets and clears it from
// the "⋯" menu. The editor, the outline and the deadlines hook are faked; chapter and days are invented.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { requestChapterMenu } from "./chapter-menu-event";
import { besideRail, ChapterPanel, dueDraftFor } from "./ChapterPanel";
import { leftHr as t } from "./messages.hr";

const KEY = "k-metode";
const fake = vi.hoisted(() => ({
  hook: { state: "ready" as string, dues: {} as Record<string, string>, set: null as unknown as (n: string, d: string | null) => Promise<string>, busy: false },
  set: null as unknown as (nodeId: string, day: string | null) => Promise<string>,
  editable: false,
  level: 1,
  dispatch: vi.fn(),
  node: null as { attrs: Record<string, unknown> } | null,
}));
const setSpy = () => vi.fn(async (_nodeId: string, _day: string | null) => "saved");

vi.mock("./use-chapter-dues", async () => {
  const { useState } = await import("react");
  return {
    useChapterDues: () => {
      const [dues, setDues] = useState<Record<string, string>>(fake.hook.dues);
      return {
        state: fake.hook.state, dues, busy: false,
        set: async (nodeId: string, day: string | null) => {
          const done = await fake.set(nodeId, day);
          if (done === "saved") setDues(day === null ? {} : { [nodeId]: day });
          return done;
        },
      };
    },
  };
});
vi.mock("@/components/editor/LocalDocument", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  useLocalEditor: () => ({ isDestroyed: false, registerPlugin() {}, unregisterPlugin() {}, state: { doc: { nodeAt: () => fake.node }, tr: { setNodeMarkup: (_pos: number, _type: unknown, attrs: unknown) => attrs } }, view: { dispatch: fake.dispatch }, isEditable: false }),
  useLocalDocumentId: () => "dok-1",
}));
vi.mock("../../../../../editor-core/src/outline/index.ts", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  createTocStore: () => {
    const snapshot = { entries: [{ key: KEY, id: KEY, level: fake.level, number: "2", title: "Metode" }], currentKey: KEY, canMoveUp: false, canMoveDown: false, editable: false };
    return { subscribe: () => () => {}, getSnapshot: () => snapshot };
  },
  headingPosition: () => 1,
}));
vi.mock("./use-left", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  useWorkSnapshot: () => ({ headings: [{}], words: [120] }),
  // Only the "can the text be edited" read follows `fake.editable`; every other read keeps its fallback.
  useEditorRead: (_editor: unknown, select: (i: { isEditable: boolean }) => unknown, fallback: unknown) =>
    (fake.editable && String(select).includes("isEditable") ? true : fallback),
}));
vi.mock("./only-chapter", () => ({ ONLY_CHAPTER_KEY: {}, onlyChapterKey: () => null, onlyChapterPlugin: () => ({}), showOnlyChapter: () => {} }));
vi.mock("../assist/ChapterHelp", () => ({ ChapterHelp: () => null }));
vi.mock("../chapter-length/ChapterLength", () => ({ ChapterLength: () => null }));
vi.mock("../chapter-length/use-chapter-targets", () => ({ useChapterTargets: () => new Map() }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

describe("ChapterPanel deadline", () => {
  let root: Root | undefined;
  let host: HTMLElement;
  beforeEach(() => { fake.level = 1; fake.node = null; fake.dispatch.mockClear(); fake.editable = false; fake.hook.state = "ready"; fake.hook.dues = {}; fake.set = setSpy(); localStorage.clear(); });
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

  const mount = async () => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(createElement(ChapterPanel, { workId: "rad-1" })); });
  };
  const facts = () => host.querySelector("[data-chapter-facts]")?.textContent ?? "";
  const openMenu = async () => { await act(async () => { requestChapterMenu(); }); };
  // The deadline field opens from the "rok" chip (prototype: the chip is the control).
  const openDue = async () => { await click(host.querySelector("[data-chapter-due-chip]") ?? undefined); };
  const button = (text: string) => [...document.body.querySelectorAll("button")].find((b) => b.textContent === text) as HTMLButtonElement;
  const click = async (el: Element | undefined) => { await act(async () => { el?.dispatchEvent(new MouseEvent("click", { bubbles: true })); }); };
  const typeDay = async (value: string) => {
    const input = document.body.querySelector<HTMLInputElement>("[data-chapter-due] input")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
  };

  it("describes the level limit without changing a third-level heading", async () => {
    fake.editable = true;
    fake.level = 3;
    await mount();
    await openMenu();
    const sheet = document.body.querySelector("[data-chapter-sheet]")!;
    const menu = sheet.querySelector('[role="menu"]')!;
    const note = document.getElementById(menu.getAttribute("aria-describedby")!);
    expect(sheet.querySelector("[data-chapter-off]")).toBeNull();
    expect(note?.getAttribute("role")).toBe("note");
    expect(note?.textContent).toContain("Četvrta razina naslova nije dostupna.");
    expect(button(t.chapter.raise).disabled).toBe(false);
    expect(button(t.chapter.lower)).toBeUndefined();
    expect(button(t.chapter.addSub)).toBeUndefined();
    expect(fake.dispatch).not.toHaveBeenCalled();
  });

  it("still offers a subheading on the second level without a fourth-level notice", async () => {
    fake.editable = true;
    fake.level = 2;
    await mount();
    await openMenu();
    const sheet = document.body.querySelector("[data-chapter-sheet]")!;
    expect(sheet.textContent).not.toContain("Četvrta razina");
    expect(button(t.chapter.addSub).disabled).toBe(false);
    expect(button(t.chapter.lower).disabled).toBe(false);
    expect(fake.dispatch).not.toHaveBeenCalled();
  });

  it.each([[null, "asAppendix", true], [true, "notAppendix", null]] as const)("ED-POB-130: a v5 chapter whose appendix is %s offers %s", async (appendix, label, next) => {
    fake.editable = true;
    fake.node = { attrs: { level: 1, appendix } };
    await mount();
    await openMenu();
    await click(button(t.chapter[label]));
    expect(fake.dispatch).toHaveBeenCalledExactlyOnceWith({ level: 1, appendix: next });
  });

  it("ED-POB-130: offers no appendix for a v4 chapter, which has no such attribute", async () => {
    fake.editable = true;
    fake.node = { attrs: { level: 1 } };
    await mount();
    await openMenu();
    expect(button(t.chapter.asAppendix)).toBeUndefined();
  });

  it("IDE-R20: a work that cannot be edited says why beside the switched-off chapter actions", async () => {
    await mount();
    await openMenu();
    const sheet = document.body.querySelector("[data-chapter-sheet]")!;
    const menu = sheet.querySelector('[role="menu"]')!;
    expect(button(t.chapter.rename).disabled).toBe(true);
    expect(document.getElementById(menu.getAttribute("aria-describedby")!)?.textContent).toBe("Rad se ne može uređivati.");
    expect(facts()).toContain("Rad se ne može uređivati.");
  });

  it("says the chapter has no deadline yet", async () => {
    await mount();
    expect(facts()).toContain(t.chapter.dueChipNone);
  });

  it("shows the set day as a Croatian date", async () => {
    fake.hook.dues = { [KEY]: "2026-12-07" };
    await mount();
    expect(facts()).toContain(t.chapter.dueChip("7. 12. 2026."));
    expect(facts()).not.toContain(t.chapter.dueChipNone);
  });

  it("sets a day from the menu and shows it", async () => {
    await mount();
    await openDue();
    await typeDay("2026-12-09");
    await click(button(t.chapter.dueSave));
    expect(fake.set).toHaveBeenCalledWith(KEY, "2026-12-09");
    expect(facts()).toContain("9. 12. 2026.");
    expect(host.querySelector("[role=status]")?.textContent).toBe(t.chapter.dueSaved);
  });

  it("clears the day from the menu and says there is none", async () => {
    fake.hook.dues = { [KEY]: "2026-12-07" };
    await mount();
    await openDue();
    await click(button(t.chapter.dueClear));
    expect(fake.set).toHaveBeenCalledWith(KEY, null);
    expect(facts()).toContain(t.chapter.dueChipNone);
    expect(host.querySelector("[role=status]")?.textContent).toBe(t.chapter.dueCleared);
  });

  it("opens the deadline field in a modal dialog of the sample's look, not inside the panel", async () => {
    await mount();
    expect(document.body.querySelector("dialog")).toBeNull();
    await openDue();
    const dialog = document.body.querySelector("dialog")!;
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(dialog.querySelector("h2")?.textContent).toBe(t.chapter.dueSet);
    expect(dialog.querySelector("[data-chapter-due] input")).not.toBeNull();
    expect(dialog.querySelector("button[aria-label='Zatvori']")).not.toBeNull();
    expect(host.querySelector("[data-chapter-facts] [data-chapter-due]")).toBeNull();
  });

  it("leaves the deadline as it was on Odustani and on Escape", async () => {
    await mount();
    await openDue();
    await click(button(t.chapter.removeNo));
    expect(document.body.querySelector("dialog")).toBeNull();
    expect(fake.set).not.toHaveBeenCalled();
    await openDue();
    await act(async () => { document.body.querySelector("dialog")!.dispatchEvent(new Event("cancel", { cancelable: true })); });
    expect(document.body.querySelector("dialog")).toBeNull();
    expect(fake.set).not.toHaveBeenCalled();
  });

  it("closes the dialog after the deadline is saved", async () => {
    await mount();
    await openDue();
    await typeDay("2026-12-09");
    await click(button(t.chapter.dueSave));
    expect(document.body.querySelector("dialog")).toBeNull();
  });

  it("offers no deadline field while the plan cannot be read", async () => {
    fake.hook.state = "unavailable";
    await mount();
    expect(facts()).toContain(t.chapter.dueChipUnavailable);
    await openMenu();
    expect(document.body.querySelector("[data-chapter-due]")).toBeNull();
  });
  it("asks before deleting the chapter in a dialog of the sample's look and keeps it on Odustani", async () => {
    fake.editable = true;
    await mount();
    await openMenu();
    const item = button(t.chapter.remove);
    expect(item.getAttribute("aria-haspopup")).toBe("dialog");
    await click(item);
    const dialog = document.body.querySelector("dialog")!;
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(dialog.querySelector("h2")?.textContent).toBe(t.chapter.remove);
    expect(dialog.querySelector("[role=alertdialog]")?.textContent).toBe(t.chapter.removeConfirm);
    expect(button(t.chapter.removeYes)).toBeTruthy();
    await click(button(t.chapter.removeNo));
    expect(document.body.querySelector("dialog")).toBeNull();
  });
});
describe("the unsaved deadline (review thread)", () => {
  it("belongs to the chapter it was typed for", () => {
    const draft = { key: "k-uvod", day: "2027-03-01" };
    expect(dueDraftFor(draft, "k-uvod")).toBe("2027-03-01");
    expect(dueDraftFor(draft, KEY)).toBeNull();
    expect(dueDraftFor(null, KEY)).toBeNull();
  });
});

describe("where the chapter sheet stands (ED-PANEL-RADNJE)", () => {
  it("starts 8 px right of the panel, its top on the row, and stays on the row without a panel", () => {
    const row = { left: 260, right: 280, top: 700, bottom: 720 };
    // The Popover puts the sheet 6 px under `bottom`: so its top lands on the row's top.
    expect(besideRail(row, 288)).toEqual({ left: 296, right: 296, top: 700, bottom: 694 });
    expect(besideRail(row, null)).toBe(row);
    // Real DOMRect coordinates are prototype getters and disappear when spread.
    const realRow = new DOMRect(260, 700, 20, 20);
    expect(besideRail(realRow, 288)).toEqual({ left: 296, right: 296, top: 700, bottom: 694 });
  });
});