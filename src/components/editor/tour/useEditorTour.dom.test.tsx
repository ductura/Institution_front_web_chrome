// @vitest-environment jsdom
// ED-PROTO-JEDNAKO (P3): the editor tour does not take the keyboard from a student already writing. Invented scope.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { forgetPersonOnDevice } from "@/client/device-forget";
import { rememberIntroLevel } from "../../../lib/intro-memory";
import { BASIC_TITLES, TOUR_STEPS } from "./tour-steps";
import { PALETTE_OPENED } from "../commands/dialog-request";
import { trackTourProgress } from "./tour-progress";
import { opensByItself, TOUR_DELAY_MS, tourKey, tourSeen, useEditorTour } from "./useEditorTour";

const SCOPE = "c".repeat(64);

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
  function Probe({ scope }: { scope: string | null }) {
    guide = useEditorTour(scope);
    seen.push(guide.open);
    return null;
  }

  beforeEach(() => {
    vi.useFakeTimers();
    seen = [];
    localStorage.clear();
    sessionStorage.clear();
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

  async function mount(scope: string | null = SCOPE) {
    root = createRoot(document.createElement("div"));
    await act(async () => { root!.render(<Probe scope={scope} />); });
    await act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); });
  }

  it("EF-237: the short level opens the short tour, Pomoć keeps every step", async () => {
    rememberIntroLevel(SCOPE, "basic");
    await mount();
    await act(async () => { vi.advanceTimersByTime(TOUR_DELAY_MS); });
    expect(guide.steps.map((step) => step.title)).toEqual(BASIC_TITLES);
    act(() => guide.close("dismiss", ""));
    act(() => guide.start());
    expect(guide.steps).toHaveLength(TOUR_STEPS.length);
  });

  it("EF-219: remembers the step a tour was left at and forgets it once finished", async () => {
    await mount();
    act(() => guide.start());
    act(() => guide.close("skip", "Navod"));
    expect(guide.startAt).toBe("Navod");
    act(() => guide.close("finish", "Donja traka"));
    expect(guide.startAt).toBeNull();
  });

  it("marks the page only for a person whose tour will not open by itself", async () => {
    await mount();
    expect(document.documentElement.dataset.editorTour).toBeUndefined();
    act(() => root!.unmount());
    localStorage.setItem(tourKey(SCOPE), "1");
    await mount();
    expect(document.documentElement.dataset.editorTour).toBe("seen");
    act(() => root!.unmount());
    expect(document.documentElement.dataset.editorTour).toBeUndefined();
    await mount("d".repeat(64));
    expect(document.documentElement.dataset.editorTour).toBeUndefined();
  });

  it("opens after the delay when nothing has the focus", async () => {
    await mount();
    await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS + 10); });
    expect(seen.at(-1)).toBe(true);
  });

  it("starts the delay when an existing sheet becomes writable without a DOM insertion", async () => {
    const sheet = document.querySelector(".ProseMirror")!;
    sheet.setAttribute("contenteditable", "false");
    await mount();
    await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS); });
    expect(guide.open).toBe(false);
    await act(async () => { sheet.setAttribute("contenteditable", "true"); });
    await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS); });
    expect(guide.open).toBe(true);
  });

  it("cancels the delay when writing is interrupted and gives the replacement sheet its own delay", async () => {
    await mount();
    const sheet = document.querySelector(".ProseMirror")!;
    await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS - 1); });
    await act(async () => { sheet.remove(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS); });
    expect(guide.open).toBe(false);
    await act(async () => { document.body.append(sheet.cloneNode()); });
    await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS - 1); });
    expect(guide.open).toBe(false);
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(guide.open).toBe(true);
  });

  it("honours a device reset after the skip was saved successfully", async () => {
    const owner = "7".repeat(64);
    await mount(owner);
    act(() => guide.start());
    act(() => guide.close("skip"));
    act(() => root!.unmount());
    localStorage.clear();
    await mount(owner);
    await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS); });
    expect(guide.steps).toEqual(TOUR_STEPS);
  });

  // jsdom has no modal windows: the dialog answers ":modal" itself.
  const windowOpens = async () => {
    const dialog = Object.assign(document.createElement("dialog"), { matches: () => true });
    await act(async () => { document.body.append(dialog); dialog.setAttribute("open", ""); });
  };

  it("gives way to a window opened over it and is not marked seen", async () => {
    await mount();
    await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS + 10); });
    expect(guide.open).toBe(true);
    await windowOpens();
    expect(guide.open).toBe(false);
    expect(tourSeen(tourKey(SCOPE), () => localStorage)).toBe(false);
  });

  it("does not come by itself over a window already open, and stays when started while that window closes", async () => {
    await mount();
    await windowOpens();
    await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS + 10); });
    expect(guide.open).toBe(false);
    await act(async () => { guide.start(); });
    await act(async () => { document.querySelector("dialog")!.removeAttribute("open"); });
    expect(guide.open).toBe(true);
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

  it("omits Find tool after the palette opens without a rail click, but keeps it in Help", async () => {
    await mount();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true }));
    await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS); });
    expect(guide.steps).toEqual(TOUR_STEPS);
    act(() => guide.close("dismiss"));
    document.dispatchEvent(new Event(PALETTE_OPENED));
    act(() => root!.unmount());
    await mount();
    await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS); });
    expect(guide.steps).toEqual(TOUR_STEPS.filter((step) => step.title !== "Pronađi alat"));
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
    expect(localStorage.length).toBe(1);
    expect(localStorage.getItem(tourKey(SCOPE) + ":used:Pisanje")).toBe("1");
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

  it.each(["text", "blocks"])("counts formatting actions from the %s toolbar group", async (group) => {
    await mount();
    document.body.insertAdjacentHTML("beforeend",
      `<div data-student-tools><div data-toolbar-group="${group}"><button><span>Alat</span></button></div></div>`);
    document.querySelector("span")!.click();
    await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS); });
    expect(guide.steps).toEqual(TOUR_STEPS.filter(step => step.title !== "Stil odlomka i oblikovanje"));
  });

  it("keeps actions from another work even when its tab wrote after this one opened", async () => {
    await mount();
    const prefix = tourKey(SCOPE) + ":used:";
    localStorage.setItem(prefix + "Izvori", "1");
    document.querySelector(".ProseMirror")!.dispatchEvent(new Event("input", { bubbles: true }));
    localStorage.setItem(prefix + "Mentor", "1");
    await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS); });
    expect(guide.steps).toEqual(TOUR_STEPS.filter(step => !["Izvori", "Pisanje", "Mentor"].includes(step.title)));
    expect(localStorage.getItem(prefix + "Izvori")).toBe("1");
    expect(localStorage.getItem(prefix + "Pisanje")).toBe("1");
  });

  it("remembers a skip from Help before the first automatic opening, only for the confirmed work owner", async () => {
    const owner = "e".repeat(64);
    await mount(owner);
    act(() => guide.start());
    act(() => guide.close("skip"));
    expect(localStorage.getItem(tourKey(owner))).toBe("1");
    act(() => root!.unmount());
    await mount(owner);
    await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS); });
    expect(guide.open).toBe(false);
    act(() => guide.start());
    expect(guide.steps).toEqual(TOUR_STEPS);
  });

  it("never carries anonymous actions or a skip over to the next signed-in work", async () => {
    await mount(null);
    document.querySelector(".ProseMirror")!.dispatchEvent(new Event("input", { bubbles: true }));
    act(() => guide.start());
    act(() => guide.close("skip"));
    expect(localStorage.length).toBe(0);
    act(() => root!.unmount());
    await mount();
    await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS); });
    expect(guide.steps).toEqual(TOUR_STEPS);
  });

  it("keeps a skip for this page when the device refuses the write", async () => {
    const owner = "8".repeat(64);
    const blocked = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    try {
      await mount(owner);
      act(() => guide.start());
      act(() => guide.close("skip"));
      act(() => root!.unmount());
      await mount(owner);
      await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS); });
      expect(guide.open).toBe(false);
    } finally { blocked.mockRestore(); }
  });

  it("retires a failed skip once another tab saved it so forgetting the device works", async () => {
    const owner = "9".repeat(64);
    await mount(owner);
    act(() => guide.start());
    const blocked = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
    try {
      act(() => guide.close("skip"));
    } finally { blocked.mockRestore(); }
    act(() => root!.unmount());
    expect(localStorage.getItem(tourKey(owner))).toBeNull();

    // Another tab succeeds. The next work in this tab sees that saved choice.
    localStorage.setItem(tourKey(owner), "1");
    await mount(owner);
    await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS); });
    expect(guide.open).toBe(false);
    act(() => root!.unmount());

    forgetPersonOnDevice(localStorage, sessionStorage);
    await mount(owner);
    await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS); });
    expect(guide.steps).toEqual(TOUR_STEPS);
  });

  it.each(["forget", "retry"])("keeps tried tools in this tab across work switches when the device is full (%s)", async (next) => {
    const owner = "5".repeat(64);
    const key = tourKey(owner) + ":used:Izvori";
    const write = Storage.prototype.setItem;
    const blocked = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k, v) {
      if (this === localStorage) throw new Error("quota");
      write.call(this, k, v);
    });
    try {
      await mount(owner);
      document.body.insertAdjacentHTML("beforeend", '<button data-dock="sources">Izvori</button>');
      const tool = document.querySelector("button")!;
      tool.click();
      expect(localStorage.length).toBe(0);
      expect(sessionStorage.getItem(key)).toBe("1");
      act(() => root!.unmount());
      await mount(owner);
      await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS); });
      expect(guide.steps).toEqual(TOUR_STEPS.filter(step => step.title !== "Izvori"));
      act(() => guide.close("dismiss"));
      act(() => guide.start());
      expect(guide.steps).toEqual(TOUR_STEPS);
      act(() => root!.unmount());
      await mount("6".repeat(64));
      await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS); });
      expect(guide.steps).toEqual(TOUR_STEPS);
      act(() => root!.unmount());
      blocked.mockRestore();
      if (next === "forget") forgetPersonOnDevice(localStorage, sessionStorage);
      await mount(owner);
      if (next === "retry") {
        tool.click();
        expect(localStorage.getItem(key)).toBe("1");
      } else {
        await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS); });
        expect(guide.steps).toEqual(TOUR_STEPS);
      }
      expect(sessionStorage.getItem(key)).toBeNull();
    } finally { blocked.mockRestore(); }
  });

  it("shortens only this visit when both stores are blocked", async () => {
    const blocked = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    try {
      await mount();
      document.body.insertAdjacentHTML("beforeend", '<div data-student-tools><button data-tool="cite">Navod</button></div>');
      document.querySelector("button")!.click();
      await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS); });
      expect(guide.steps).toEqual(TOUR_STEPS.filter((step) => step.title !== "Navod"));
      act(() => root!.unmount());
      await mount();
      await act(async () => { await vi.advanceTimersByTimeAsync(TOUR_DELAY_MS); });
      expect(guide.steps).toEqual(TOUR_STEPS);
    } finally {
      blocked.mockRestore();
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
