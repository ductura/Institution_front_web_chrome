// @vitest-environment jsdom
// Review threads on PR #2051: the legend offers only the marks that are drawn (replay narrowed to one paragraph), and Escape
// in an open picker closes the picker without closing the window around the rail.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Rail } from "./Rail";
import { railMessages as r } from "./rail.messages.hr";
import type { Histories } from "./video";
import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import type { SessionSpan } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const paste = (index: number) => ({ entry: "change", index, kind: "insert", source: "paste", before: "", after: "x", removed: "", inserted: "pasted text" });
const histories = new Map([["a", [paste(1)]], ["b", [paste(2)]]]) as unknown as Histories;

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.restoreAllMocks(); });

function mount(steps: number[], onWindowKey = vi.fn()) {
  const onSeek = vi.fn();
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h("div", { onKeyDown: onWindowKey },
    h(Rail, { steps, place: 0, n: 0, total: 2, held: false, spans: [], histories, percent: 0, session: null, onSeek }))));
  return { host, onWindowKey, onSeek };
}
const legendButton = (host: HTMLElement) => [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === r.legendPaste)!;
const items = (host: HTMLElement) => host.querySelectorAll('[data-picker="legend"] button');

describe("Rail: review threads", () => {
  it.each([320, 980])("includes the visible session label in its meaningful accessible name at %s px", (width) => {
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(width);
    const spans: SessionSpan[] = [
      { number: 1, first: 1, last: 2, startedAt: "", endedAt: "" },
      { number: 2, first: 3, last: 4, startedAt: "", endedAt: "" },
    ];
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    const onSeek = vi.fn();
    act(() => root!.render(h(Rail, { steps: [1, 2, 3, 4], place: 0, n: 1, total: 4, held: false, spans,
      histories: new Map(), percent: 0, session: 1, onSeek })));
    const buttons = [...host.querySelectorAll<HTMLButtonElement>('button[title^="Sesija "]')];
    expect(buttons).toHaveLength(2);
    expect(buttons.map((button) => button.textContent)).toEqual(width < 440 ? ["S1", "S2"] : ["Sesija 1", "Sesija 2"]);
    buttons.forEach((button, index) => {
      expect(button.getAttribute("aria-label")).toBe(`${button.textContent}, Skoči na sesiju ${index + 1}`);
    });
    act(() => buttons[1]!.click());
    expect(onSeek).toHaveBeenCalledWith(3);
  });

  it("offers an annotation-only overlap from either legend and keeps the ordinary event unmarked", () => {
    const onSeek = vi.fn();
    const changes: ReplayPlayerChange[] = [
      { index: 1, source: "editor", kind: "format", evidenceKind: "observed", segment: 0, blockIds: [] },
      { index: 2, source: "unattributed", kind: "format", evidenceKind: "observed", segment: 1, blockIds: [],
        restore: { revision: 8, restoredFromRevision: 3 }, suggestion: { beforeRevision: 7, authorRole: "teacher" } },
    ];
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => root!.render(h(Rail, { steps: [1, 2], place: 0, n: 1, total: 2, held: false, spans: [], histories: new Map(), changes, percent: 0, session: null, onSeek })));
    const markers = host.querySelectorAll<HTMLButtonElement>("button[data-pack]");
    expect(markers).toHaveLength(1);
    expect(markers[0]!.getAttribute("aria-label")).toContain("Vraćena verzija 3 kao verzija 8; Prihvaćen prijedlog nastavnika");
    for (const label of [r.legendRestore, r.legendSuggestion]) {
      const legend = [...host.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent === label)!;
      act(() => legend.click());
      const offered = items(host);
      expect(offered).toHaveLength(1);
      expect(offered[0]!.textContent).toContain("Vraćena verzija 3 kao verzija 8; Prihvaćen prijedlog nastavnika");
      act(() => (offered[0] as HTMLButtonElement).click());
      expect(onSeek).toHaveBeenLastCalledWith(2);
    }
  });

  it("offers in the legend only the marks that are on the narrowed track", () => {
    const whole = mount([0, 1, 2]);
    act(() => legendButton(whole.host).click());
    expect(items(whole.host).length).toBe(2);
    act(() => root?.unmount()); root = null; document.body.innerHTML = "";

    const narrowed = mount([0, 1]);
    act(() => legendButton(narrowed.host).click());
    expect(items(narrowed.host).length).toBe(1);
  });

  it("closes only the picker on Escape and lets the second Escape through to the window", () => {
    const { host, onWindowKey } = mount([0, 1, 2]);
    const button = legendButton(host);
    act(() => button.click());
    expect(host.querySelector('[data-picker="legend"]')).not.toBeNull();
    act(() => { button.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
    expect(host.querySelector('[data-picker="legend"]')).toBeNull();
    expect(onWindowKey).not.toHaveBeenCalled();
    act(() => { button.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
    expect(onWindowKey).toHaveBeenCalledTimes(1);
  });
});

describe("Rail: the preview describes the pointed step", () => {
  function setup(steps: number[], n = 0, held = false, history: Histories = new Map()) {
    const onSeek = vi.fn();
    const changes: ReplayPlayerChange[] = [
      { index: 1, source: "editor", kind: "structure", segment: 0, blockIds: [] },
      { index: 2, source: "editor", kind: "format", segment: 0, blockIds: ["a"] },
      { index: 3, source: "unattributed", kind: "format", segment: 0, blockIds: [], restore: { revision: 8, restoredFromRevision: 3 } },
    ];
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => root!.render(h(Rail, { steps, place: Math.max(0, steps.indexOf(n)), n, total: 3, held, spans: [], histories: history, changes, percent: 0, session: null, onSeek })));
    const range = host.querySelector("input")!;
    vi.spyOn(range.parentElement!, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 300, 40));
    function preview(x: number, pointerType = "mouse") {
      const event = new MouseEvent(pointerType === "touch" ? "pointerdown" : "pointermove", { bubbles: true, clientX: x });
      Object.defineProperties(event, { pointerType: { value: pointerType }, pointerId: { value: 1 }, isPrimary: { value: true } });
      act(() => { range.dispatchEvent(event); });
      return Array.from(host.querySelector("small")!.parentElement!.children, child => child.textContent).filter(Boolean);
    }
    return { preview, onSeek, range };
  }

  it("names the same formatting in the accessible slider value as in the preview", () => {
    const { range, preview } = setup([1, 2, 3], 2);
    expect(range.getAttribute("aria-valuetext")).toBe("Promjena 2 od 3, Oblikovanje");
    expect(preview(150)).toEqual(["Promjena 2", "Oblikovanje"]);
  });

  it("never adds document content or a formatting label when the preview contains text", () => {
    const { range, preview } = setup([1, 2, 3], 2, false, histories);
    expect(preview(150)).toContain("pasted text");
    expect(range.getAttribute("aria-valuetext")).toBe("Promjena 2 od 3");
  });

  it.each([[0, false], [2, true], [3, false]] as const)(
    "does not announce formatting for the initial position, baseline or restoration at %s", (n, held) => {
      const { range } = setup([2, 3], n, held);
      expect(range.getAttribute("aria-valuetext")).not.toContain("Oblikovanje");
    },
  );

  it.each(["touch", "mouse"])("names formatting without claiming the initial state on %s", pointer => {
    const { preview, onSeek } = setup([1, 2, 3]);
    expect(preview(150, pointer)).toEqual(["Promjena 2", "Oblikovanje"]);
    expect(onSeek).not.toHaveBeenCalled();
  });

  it("distinguishes the start, an unavailable excerpt and a recorded annotation", () => {
    const { preview } = setup([0, 1, 2, 3]);
    expect(preview(0)).toEqual([r.previewStart]);
    expect(preview(100)).toEqual(["Promjena 1", "Nema tekstualnog isječka."]);
    expect(preview(300)).toContain("Vraćena verzija 3 kao verzija 8");
  });

  it("holds only the baseline of a later selection", () => {
    const { preview } = setup([1, 2, 3], 1, true);
    expect(preview(0)).toEqual(["Stanje prije odabranog dijela"]);
    expect(preview(150)).toEqual(["Promjena 2", "Oblikovanje"]);
  });

  it("keeps the previous change out of a selection after playback and drops a stale preview", () => {
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(70);
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    const steps = [1, 2, 3];
    function render(baseline: number | null, n: number) {
      act(() => root!.render(h(Rail, { steps, baseline, place: steps.indexOf(n), n, total: 3, held: n === baseline,
        spans: [], histories, percent: 0, session: null, onSeek: vi.fn() })));
    }
    render(null, 1);
    const range = host.querySelector("input")!;
    const hover = () => act(() => { range.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: 0 })); });
    hover();
    expect(host.querySelector("small")!.parentElement!.textContent).toContain("pasted text");

    render(1, 1);
    expect(host.querySelector("small")).toBeNull();
    render(1, 3);
    hover();
    expect(host.querySelector("small")!.parentElement!.textContent).toBe(r.previewBaseline);
    const mark = host.querySelector("[data-pack]")!;
    expect(mark.getAttribute("aria-label")).toContain("promjena 2");
    expect(mark.getAttribute("aria-label")).not.toContain("promjena 1");
    act(() => legendButton(host).click());
    expect(items(host)).toHaveLength(1);
    expect(items(host)[0]!.textContent).toContain("promjena 2");
  });

  it("keeps a pack of close changes together", () => {
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(70);
    const { host } = mount([0, 1, 2]);
    const tag = host.querySelector("[data-pack]")!;
    act(() => { tag.dispatchEvent(new MouseEvent("pointermove", { bubbles: true })); });
    const preview = host.querySelector("small")!.parentElement!.textContent;
    expect(preview).toContain(r.previewNear(2));
    expect(preview).not.toContain(r.previewStart);
    expect(preview).toContain("promjena 1");
    expect(preview).toContain("promjena 2");
  });
});

describe("Rail: touch preview", () => {
  function setup() {
    const { host, onSeek } = mount([0, 1, 2]);
    const range = host.querySelector("input")!;
    const tag = host.querySelector<HTMLButtonElement>("[data-pack]")!;
    vi.spyOn(range.parentElement!, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 300, 40));
    function touch(type: string, x: number, timeStamp: number, target: Element = range, pointerId = 1) {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x });
      Object.defineProperties(event, {
        pointerId: { value: pointerId }, isPrimary: { value: pointerId === 1 },
        pointerType: { value: "touch" }, timeStamp: { value: timeStamp },
      });
      act(() => { target.dispatchEvent(event); });
    }
    return { host, onSeek, range, tag, touch };
  }

  it("previews on contact and across the range, without seeking on release", () => {
    const { host, onSeek, range, touch } = setup();
    const start = new Event("touchstart", { cancelable: true, bubbles: true });
    range.dispatchEvent(start);
    expect(start.defaultPrevented).toBe(true);
    touch("pointerdown", 150, 1);
    expect(host.querySelector("small")?.textContent).toBe(r.previewChange(1));
    expect(host.querySelector("mark")?.textContent).toBe("pasted text");
    touch("pointermove", 300, 50);
    expect(host.querySelector("small")?.textContent).toBe(r.previewChange(2));
    touch("pointerup", 300, 100);
    expect(host.querySelector("small")).toBeNull();
    expect(range.value).toBe("0");
    expect(onSeek).not.toHaveBeenCalled();
  });

  it.each(["pointercancel", "lostpointercapture"])("clears on %s and accepts the next tap", (end) => {
    const { host, onSeek, touch, tag } = setup();
    touch("pointerdown", 150, 1, tag);
    touch("pointerup", 150, 10, undefined, 2);
    expect(host.querySelector("small")).not.toBeNull();
    touch(end, 150, 50, tag);
    expect(host.querySelector("small")).toBeNull();
    touch("pointerup", 150, 60, tag);
    act(() => { tag.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })); });
    expect(onSeek).not.toHaveBeenCalled();
    touch("pointerdown", 300, 100);
    touch("pointerup", 300, 180);
    expect(onSeek.mock.calls).toEqual([[2]]);
  });

  it("keeps a held range or mark in preview and allows keyboard and tap activation", () => {
    const { tag, touch, onSeek } = setup();
    touch("pointerdown", 150, 1);
    touch("pointerup", 150, 600);
    const click = () => act(() => { tag.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })); });
    touch("pointerdown", 150, 700, tag);
    touch("pointerup", 150, 1300, tag);
    click();
    touch("pointerdown", 150, 1400, tag);
    touch("pointermove", 300, 1450, tag);
    touch("pointerup", 300, 1500, tag);
    expect(onSeek).not.toHaveBeenCalled();
    act(() => tag.click());
    touch("pointerdown", 150, 1600, tag);
    touch("pointerup", 150, 1700, tag);
    click();
    expect(onSeek.mock.calls).toEqual([[1], [1]]);
  });
});
