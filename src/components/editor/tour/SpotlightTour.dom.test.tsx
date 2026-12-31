// @vitest-environment jsdom
// ED-VODIC: the spotlight tour shows one step at a time, skips parts that are not on the page and keeps the focus on its card.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { SpotlightTour, type TourClose, type TourStep } from "./SpotlightTour";
import { TOUR_STEPS } from "./tour-steps";
import { markTourSeen, tourKey, tourSeen } from "./useEditorTour";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// jsdom has no layout: an element with data-lit has a box, the rest has none.
beforeAll(() => {
  Element.prototype.getBoundingClientRect = function box(this: Element) {
    const lit = this.hasAttribute("data-lit");
    return { x: 20, y: 20, left: 20, top: 20, right: lit ? 120 : 20, bottom: lit ? 60 : 20, width: lit ? 100 : 0, height: lit ? 40 : 0, toJSON() {} } as DOMRect;
  };
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} disconnect() {} unobserve() {} };
  Element.prototype.scrollIntoView ??= () => {};
});

const roots: Root[] = [];
afterEach(() => {
  act(() => { while (roots.length) roots.pop()!.unmount(); });
  document.body.innerHTML = "";
  localStorage.clear();
});

const steps: TourStep[] = [
  { section: "Prvi dio", title: "Prvi korak", text: "Opis prvog.", target: "#a" },
  { section: "Prvi dio", title: "Nema ga", text: "Ovaj dio nije na stranici.", target: "#missing" },
  { section: "Drugi dio", title: "Drugi korak", text: "Opis drugog.", target: "#b" },
  { section: "Drugi dio", title: "Treći korak", text: "Opis trećeg.", target: "#c" },
];

function mount(list: readonly TourStep[] = steps, focusText?: () => boolean) {
  const page = document.createElement("div");
  page.innerHTML = '<button id="a" data-lit>A</button><button id="b" data-lit>B</button><button id="c" data-lit>C</button>';
  document.body.append(page);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  const closed: TourClose[] = [];
  act(() => root.render(<SpotlightTour steps={list} onClose={(how) => closed.push(how)} focusText={focusText} />));
  return closed;
}
const card = () => document.querySelector<HTMLElement>('[role="dialog"]')!;
const button = (name: string) => Array.from(card().querySelectorAll("button")).find((b) => b.textContent === name)!;
const click = (name: string) => act(() => button(name).click());
const key = (init: KeyboardEventInit) => act(() => { card().dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init })); });

describe("SpotlightTour", () => {
  it("shows the first step in a dialog on the body, with its counter", () => {
    mount();
    expect(card().textContent).toContain("Prvi korak");
    expect(card().textContent).toContain("Opis prvog.");
    expect(card().textContent).toContain("1 od 3");
    expect(card().parentElement?.parentElement).toBe(document.body);
    expect(card().getAttribute("aria-modal")).toBe("true");
  });

  it("locks the whole background, including later portals, and restores only its own changes", async () => {
    const help = document.createElement("button");
    const blocked = document.createElement("section");
    blocked.setAttribute("inert", "inert");
    document.body.append(help, blocked);
    help.focus();
    mount();
    expect(help.hasAttribute("inert")).toBe(true);
    expect(document.querySelector("#a")?.closest("[inert]")).not.toBeNull();
    expect(card().closest("[inert]")).toBeNull();
    const later = document.createElement("button");
    document.body.append(later);
    await Promise.resolve();
    expect(later.hasAttribute("inert")).toBe(true);
    click("Dalje");
    expect(button("Dalje")).toBe(document.activeElement);
    expect(help.hasAttribute("inert")).toBe(true);
    act(() => roots.pop()!.unmount());
    expect(document.activeElement).toBe(help);
    expect(help.hasAttribute("inert")).toBe(false);
    expect(later.hasAttribute("inert")).toBe(false);
    expect(blocked.getAttribute("inert")).toBe("inert");
  });

  it("goes forward and back, and has no Natrag on the first step", () => {
    mount();
    expect(button("Natrag")).toBeUndefined();
    click("Dalje");
    expect(card().textContent).toContain("Drugi korak");
    expect(card().textContent).toContain("2 od 3");
    click("Natrag");
    expect(card().textContent).toContain("Prvi korak");
  });

  it("skips a step whose part is not on the page", () => {
    mount();
    expect(card().textContent).not.toContain("Nema ga");
    click("Dalje");
    expect(card().textContent).toContain("Drugi korak");
  });

  it("keeps the active target on resize and skips it when it disappears", () => {
    mount();
    const resize = () => act(() => { window.dispatchEvent(new Event("resize")); });
    click("Dalje");
    document.querySelector("#a")!.removeAttribute("data-lit");
    resize();
    expect(card().textContent).toContain("Drugi korak");
    expect(card().textContent).toContain("1 od 2");
    expect(button("Dalje")).toBe(document.activeElement);
    document.querySelector("#b")!.removeAttribute("data-lit");
    resize();
    expect(card().textContent).toContain("Treći korak");
    expect(card().textContent).toContain("1 od 1");
    expect(button("Završi")).toBe(document.activeElement);
    document.querySelector("#a")!.setAttribute("data-lit", "");
    resize();
    expect(card().textContent).toContain("2 od 2");
    document.querySelector("#c")!.removeAttribute("data-lit");
    resize();
    expect(card().textContent).toContain("Prvi korak");
  });

  it("finishes on the last step with Završi", () => {
    const closed = mount();
    click("Dalje");
    click("Dalje");
    expect(button("Dalje")).toBeUndefined();
    click("Završi");
    expect(closed).toEqual(["finish"]);
  });

  it("skips with Preskoči vodič", () => {
    const closed = mount();
    click("Preskoči vodič");
    expect(closed).toEqual(["skip"]);
  });

  it("closes with Esc as a dismissal, and moves with the arrow keys", () => {
    const closed = mount();
    key({ key: "ArrowRight" });
    expect(card().textContent).toContain("Drugi korak");
    key({ key: "ArrowLeft" });
    expect(card().textContent).toContain("Prvi korak");
    key({ key: "Escape" });
    expect(closed).toEqual(["dismiss"]);
  });

  it("keeps the focus on the card with Tab and Shift+Tab", () => {
    mount();
    click("Dalje");
    const inside = Array.from(card().querySelectorAll("button"));
    expect(inside.includes(document.activeElement as HTMLButtonElement)).toBe(true);
    for (let i = 0; i < inside.length + 2; i++) {
      key({ key: "Tab" });
      expect(card().contains(document.activeElement)).toBe(true);
    }
    for (let i = 0; i < inside.length + 2; i++) {
      key({ key: "Tab", shiftKey: true });
      expect(card().contains(document.activeElement)).toBe(true);
    }
  });

  it("leads into the text after closing, also when started from a button, but not on a phone or a locked work", () => {
    const help = document.createElement("button");
    document.body.append(help);
    const focusText = vi.fn(() => true);
    mount(steps, focusText);
    expect(focusText).not.toHaveBeenCalled();
    act(() => roots.pop()!.unmount());
    expect(focusText).toHaveBeenCalledTimes(1);
    help.focus();
    const restore = vi.spyOn(help, "focus");
    mount(steps, focusText);
    expect(card().contains(document.activeElement)).toBe(true);
    act(() => roots.pop()!.unmount());
    expect(focusText).toHaveBeenCalledTimes(2);
    expect(restore).not.toHaveBeenCalled();
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    help.focus();
    restore.mockClear();
    mount(steps, focusText);
    act(() => roots.pop()!.unmount());
    vi.unstubAllGlobals();
    expect(focusText).toHaveBeenCalledTimes(2);
    expect(document.activeElement).toBe(help);
    expect(restore).toHaveBeenCalledWith({ preventScroll: true });
    mount(steps, () => false);
    act(() => roots.pop()!.unmount());
    expect(document.activeElement).toBe(help);
  });

  it("closes at once when no part of the tour is on the page", () => {
    const closed = mount([steps[1]!]);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(closed).toEqual(["dismiss"]);
  });
});

describe("tour steps", () => {
  it("has the 24 approved steps with unique titles and no forbidden marks", () => {
    expect(TOUR_STEPS).toHaveLength(24);
    expect(new Set(TOUR_STEPS.map((s) => s.title)).size).toBe(24);
    for (const s of TOUR_STEPS) {
      expect(s.target.length).toBeGreaterThan(0);
      expect(`${s.title} ${s.text}`).not.toMatch(new RegExp(["[·]|izmi", "šljeno"].join(""), "i"));
    }
  });

  it("every selector is valid", () => {
    for (const s of TOUR_STEPS) expect(() => document.querySelectorAll(s.target)).not.toThrow();
  });
});

describe("tour memory", () => {
  it("remembers a finished or skipped tour per user, and nothing else", () => {
    const store = () => window.localStorage;
    const key = tourKey("student-1");
    expect(tourSeen(key, store)).toBe(false);
    expect(tourSeen(tourKey("student-2"), store)).toBe(false);
    markTourSeen(key, store);
    expect(tourSeen(key, store)).toBe(true);
    expect(localStorage.getItem(key)).toBe("1");
    expect(tourSeen(tourKey("student-2"), store)).toBe(false);
  });

  it("keeps the earlier guide's key per account, and showing or Esc writes nothing", () => {
    const saved = new Map<string, string>();
    const store = () => ({ getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v) });
    const a = "a".repeat(64);
    const b = "b".repeat(64);
    expect(tourKey(a)).toBe(`ductura:editor-onboarding:v1:${a}`);
    expect(tourSeen(tourKey(a), store)).toBe(false);
    expect([...saved.values()]).toEqual([]);
    const done = vi.fn();
    const root = createRoot(document.body.appendChild(document.createElement("div")));
    act(() => root.render(<SpotlightTour steps={[{ section: "S", title: "T", text: "x", target: "body" }]} onClose={done} />));
    expect([...saved.values()]).toEqual([]);
    act(() => root.unmount());
    markTourSeen(tourKey(a), store);
    expect(tourSeen(tourKey(a), store)).toBe(true);
    expect(tourSeen(tourKey(b), store)).toBe(false);
    expect([...saved.values()]).toEqual(["1"]);
  });

  it("still remembers for this page when storage throws", () => {
    const broken = () => { throw new Error("blocked"); };
    const key = tourKey("student-3");
    vi.spyOn(console, "error").mockImplementation(() => {});
    markTourSeen(key, broken);
    expect(tourSeen(key, broken)).toBe(true);
  });
});
