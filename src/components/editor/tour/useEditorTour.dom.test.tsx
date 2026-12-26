// @vitest-environment jsdom
// ED-PROTO-JEDNAKO (P3): the editor tour does not take the keyboard from a student already writing. Invented scope.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TOUR_STEPS } from "./tour-steps";
import { trackTourProgress } from "./tour-progress";
import { opensByItself, TOUR_DELAY_MS, tourKey, tourSeen, useEditorTour } from "./useEditorTour";

const SCOPE = "c".repeat(64);

vi.mock("../EditorPage.scope", () => ({
  readJournalScope: () => Promise.resolve({ kind: "scope", scope: SCOPE, session: { tag: "izmisljena-oznaka-prijave-0009" } }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("opensByItself", () => {
  it("opens while nothing has the focus", () => {
    expect(opensByItself(null, document.body)).toBe(true);
    expect(opensByItself(document.body, document.body)).toBe(true);
  });

  it("stays away when the sheet or a field has the focus", () => {
    const sheet = document.createElement("div");
    sheet.setAttribute("contenteditable", "true");
    const field = document.createElement("input");
    document.body.append(sheet, field);
    expect(opensByItself(sheet, document.body)).toBe(false);
    expect(opensByItself(field, document.body)).toBe(false);
    sheet.remove();
    field.remove();
  });
});

describe("useEditorTour by itself", () => {
  let root: Root | undefined;
  let seen: boolean[] = [];

  let guide: ReturnType<typeof useEditorTour>;
  function Probe() {
    guide = useEditorTour();
    seen.push(guide.open);
    return null;
  }

  beforeEach(() => {
    vi.useFakeTimers();
    seen = [];
    localStorage.clear();
    const sheet = document.createElement("div");
    sheet.className = "ProseMirror";
    sheet.setAttribute("contenteditable", "true");
    sheet.tabIndex = 0;
    document.body.append(sheet);
  });

  afterEach(() => {
    act(() => root?.unmount());
    root = undefined;
    document.body.innerHTML = "";
    vi.useRealTimers();
  });

  async function mount() {
    root = createRoot(document.createElement("div"));
    await act(async () => { root!.render(<Probe />); });
    await act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); });
  }

  it("opens after the delay when nothing has the focus", async () => {
    await mount();
    await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS + 10); });
    expect(seen.at(-1)).toBe(true);
  });

  it("does not open and is not marked seen when the student is already in the sheet", async () => {
    await mount();
    document.querySelector<HTMLElement>(".ProseMirror")!.focus();
    await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS + 500); });
    expect(seen.every((open) => !open)).toBe(true);
    expect(tourSeen(tourKey(SCOPE), () => localStorage)).toBe(false);
  });

  it("omits a used phone or desktop tool on the next visit but keeps the full guide in Help", async () => {
    await mount();
    document.body.insertAdjacentHTML("beforeend", '<button data-dock="sources"><span>Izvori</span></button>');
    document.querySelector("span")!.click();
    act(() => root!.unmount());
    await mount();
    await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS); });
    expect(guide.steps).toEqual(TOUR_STEPS.filter((step) => step.title !== "Izvori"));
    act(() => guide.close("dismiss"));
    act(() => guide.start());
    expect(guide.steps).toEqual(TOUR_STEPS);
  });

  it("counts writing once, without remembering the text or hiding a step for another student", () => {
    const tracker = trackTourProgress(tourKey(SCOPE));
    const sheet = document.querySelector<HTMLElement>(".ProseMirror")!;
    const article = document.createElement("article");
    article.className = "sheet";
    document.body.append(article);
    article.append(sheet);
    sheet.click();
    expect(tracker.remaining()).toEqual(TOUR_STEPS);
    sheet.textContent = "Ogledni odlomak";
    sheet.dispatchEvent(new Event("input", { bubbles: true }));
    tracker.stop();
    expect(tracker.remaining()).toEqual(TOUR_STEPS.filter((step) => step.title !== "Pisanje"));
    expect(localStorage.getItem(tourKey(SCOPE) + ":used")).toBe('["Pisanje"]');
    const other = trackTourProgress(tourKey("d".repeat(64)));
    expect(other.remaining()).toEqual(TOUR_STEPS);
    other.stop();
  });

  it("still counts tool input after writing", () => {
    const tracker = trackTourProgress(tourKey(SCOPE));
    try {
      document.querySelector(".ProseMirror")!.dispatchEvent(new Event("input", { bubbles: true }));
      const tool = document.createElement("select");
      tool.setAttribute("aria-label", "Stil odlomka");
      document.body.append(tool);
      tool.dispatchEvent(new Event("input", { bubbles: true }));
      expect(tracker.remaining()).toEqual(TOUR_STEPS.filter(
        (step) => !["Pisanje", "Stil odlomka i oblikovanje"].includes(step.title),
      ));
    } finally {
      tracker.stop();
    }
  });

  it("shortens the automatic guide even with storage blocked", async () => {
    const blocked = vi.spyOn(window, "localStorage", "get").mockImplementation(() => { throw new Error("blocked"); });
    try {
      await mount();
      document.body.insertAdjacentHTML("beforeend", '<div data-student-tools><button data-tool="cite">Navod</button></div>');
      document.querySelector("button")!.click();
      await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS); });
      expect(guide.steps).toEqual(TOUR_STEPS.filter((step) => step.title !== "Navod"));
    } finally {
      blocked.mockRestore();
    }
  });
});
