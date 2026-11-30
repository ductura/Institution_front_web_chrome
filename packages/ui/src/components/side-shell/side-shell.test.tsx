// @vitest-environment jsdom
import axe from "axe-core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { uiMessagesEn, uiMessagesHr } from "../../i18n/catalogue";
import { SideShell, type SideShellProps } from "./SideShell";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Invented navigation only; the words are the prototype's (Ductura_student.html shell()).
const ITEMS = [
  { href: "/zadaci", label: "Moji zadaci" },
  { href: "/zadaci/kolegiji", label: "Moji kolegiji" },
  { href: "/upis", label: "Upis u kolegij" },
];

let root: Root | null = null;
let host: HTMLDivElement;
let wide = false;
const listeners = new Set<() => void>();

beforeEach(() => {
  wide = false;
  window.matchMedia = vi.fn(() => ({
    get matches() { return wide; },
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host?.remove();
  listeners.clear();
});

function mount(props: Partial<SideShellProps> = {}) {
  host = document.createElement("div");
  document.body.append(host);
  // jsdom does not navigate; the shell's own click handling still runs.
  host.addEventListener("click", (event) => event.preventDefault());
  root = createRoot(host);
  act(() => root!.render(
    <SideShell role="student" name="Ductura" homeHref="/zadaci" homeLabel={uiMessagesHr.sideShell.home.student}
      sideLabel="Bočna navigacija" navLabel="Radni prostor" items={ITEMS} current="/zadaci"
      menuLabel={uiMessagesHr.sideShell.menu} themeLabel="Promijeni svijetlu ili tamnu temu"
      links={[{ href: "/kako-radi", label: "Kako Ductura radi" }]}
      account={<button type="button">Odjava</button>} {...props}>
      <h1>Vaš studentski prostor</h1>
    </SideShell>,
  ));
  const side = host.querySelector("aside")!;
  const menu = [...host.querySelectorAll("button")].find((b) => b.textContent === "Izbornik")!;
  return { side, menu };
}

describe("SideShell (the prototypes' shell, VIZ-0)", () => {
  it("has the prototype's parts: the D mark home, the navigation with the current page, the foot and the main", () => {
    const { side } = mount();
    const brand = side.querySelector("a")!;
    expect(brand.getAttribute("aria-label")).toBe("Ductura, studentska početna");
    expect(brand.getAttribute("href")).toBe("/zadaci");
    expect(brand.textContent).toBe("Ductura");
    expect(brand.querySelector("svg")?.getAttribute("width")).toBe("28");
    const nav = side.querySelector("nav")!;
    expect(nav.getAttribute("aria-label")).toBe("Radni prostor");
    expect([...nav.querySelectorAll("a")].map((a) => a.textContent)).toEqual(["Moji zadaci", "Moji kolegiji", "Upis u kolegij"]);
    expect(nav.querySelector('[aria-current="page"]')?.textContent).toBe("Moji zadaci");
    expect(side.querySelector('button[aria-label="Promijeni svijetlu ili tamnu temu"]')?.textContent).toBe("◐");
    expect(host.querySelector("main#sadrzaj")?.getAttribute("tabindex")).toBe("-1");
    expect(host.querySelector("[data-shell-role]")?.getAttribute("data-shell-role")).toBe("student");
  });

  it("shows the institution's name in the foot when there is one", () => {
    mount({ context: "Izmišljeni fakultet" });
    expect(host.querySelector("aside p")?.textContent).toBe("Izmišljeni fakultet");
  });

  it("marks the teacher's frame, which the tokens widen (prototype.css)", () => {
    mount({ role: "teacher" });
    expect(host.querySelector("[data-shell-role]")?.getAttribute("data-shell-role")).toBe("teacher");
  });

  it("Izbornik opens the side bar in place; Esc closes it and gives focus back", () => {
    const { side, menu } = mount();
    expect(menu.getAttribute("aria-expanded")).toBe("false");
    expect(menu.getAttribute("aria-controls")).toBe(side.id);
    act(() => menu.click());
    expect(side.dataset.open).toBe("true");
    expect(menu.getAttribute("aria-expanded")).toBe("true");
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(side.dataset.open).toBe("false");
    expect(document.activeElement).toBe(menu);
  });

  it("following a link closes it, and so does a window that grows to 768 px", () => {
    const { side, menu } = mount();
    act(() => menu.click());
    act(() => side.querySelectorAll("nav a")[1]!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
    expect(side.dataset.open).toBe("false");
    act(() => menu.click());
    wide = true;
    act(() => listeners.forEach((fn) => fn()));
    expect(side.dataset.open).toBe("false");
  });

  it("the theme button flips the theme on <html>", () => {
    const { side } = mount();
    document.documentElement.setAttribute("data-theme", "dark");
    act(() => side.querySelector<HTMLButtonElement>('button[aria-label^="Promijeni"]')!.click());
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  });

  it("in the catalogue the frame is a div, so there is never a second main", () => {
    mount({ frame: "div" });
    expect(host.querySelector("main")).toBeNull();
  });

  it("has no axe findings", async () => {
    mount();
    const result = await axe.run(host, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });

  it("has its words in both catalogues", () => {
    expect(uiMessagesEn.sideShell.menu).toBe("Menu");
    expect(Object.keys(uiMessagesEn.sideShell.home)).toEqual(Object.keys(uiMessagesHr.sideShell.home));
  });
});

describe("VIZ-TRAKA-STAKLO: the left glass rail", () => {
  const down = (el: Element, x: number) => act(() => { el.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: x })); });
  const move = (el: Element, x: number) => act(() => { el.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: x })); });
  const up = (el: Element, x: number) => act(() => { el.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX: x })); });
  const key = (el: Element, k: string, shiftKey = false) => act(() => { el.dispatchEvent(new KeyboardEvent("keydown", { key: k, shiftKey, bubbles: true, cancelable: true })); });
  const handle = () => host.querySelector<HTMLElement>('[role="separator"]')!;
  const shell = () => host.querySelector<HTMLElement>("[data-shell-role]")!;

  beforeEach(() => {
    window.localStorage.clear();
    Element.prototype.setPointerCapture = vi.fn();
  });

  it("starts at 232 px on the desktop with a labelled, focusable handle", () => {
    wide = true;
    mount();
    expect(shell().dataset.mode).toBe("desktop");
    expect(shell().style.getPropertyValue("--side-w")).toBe("232px");
    expect(handle().getAttribute("aria-label")).toBe("Širina bočne trake");
    expect(handle().getAttribute("aria-valuemin")).toBe("64");
    expect(handle().getAttribute("aria-valuemax")).toBe("300");
    expect(handle().getAttribute("aria-valuenow")).toBe("232");
    expect(handle().tabIndex).toBe(0);
  });

  it("moves by keyboard: Home 64, End 300, arrows step, Enter toggles, double click resets", () => {
    wide = true;
    mount();
    key(handle(), "Home");
    expect(handle().getAttribute("aria-valuenow")).toBe("64");
    expect(handle().getAttribute("aria-valuetext")).toBe("sažeta");
    key(handle(), "ArrowRight");
    expect(handle().getAttribute("aria-valuenow")).toBe("120");
    key(handle(), "ArrowRight");
    expect(handle().getAttribute("aria-valuenow")).toBe("136");
    key(handle(), "End");
    expect(handle().getAttribute("aria-valuenow")).toBe("300");
    key(handle(), "Enter");
    expect(handle().getAttribute("aria-valuenow")).toBe("64");
    key(handle(), "Enter");
    expect(handle().getAttribute("aria-valuenow")).toBe("300");
    act(() => { handle().dispatchEvent(new MouseEvent("dblclick", { bubbles: true })); });
    expect(handle().getAttribute("aria-valuenow")).toBe("232");
  });

  it("a drag below the threshold snaps to 64, near 232 it magnets to 232", () => {
    wide = true;
    mount();
    down(handle(), 232);
    move(handle(), 40);
    up(handle(), 40);
    expect(handle().getAttribute("aria-valuenow")).toBe("64");
    down(handle(), 64);
    move(handle(), 64 + 163);
    up(handle(), 64 + 163);
    expect(handle().getAttribute("aria-valuenow")).toBe("232");
  });

  it("keeps the width on the desktop only", () => {
    wide = true;
    mount();
    key(handle(), "End");
    expect(window.localStorage.getItem("ductura-traka")).not.toBeNull();
    act(() => root!.unmount());
    host.remove();
    mount();
    expect(handle().getAttribute("aria-valuenow")).toBe("300");
  });

  it("a tablet always starts narrow and keeps nothing", () => {
    window.localStorage.setItem("ductura-traka", JSON.stringify({ w: 300, siroka: true }));
    window.matchMedia = vi.fn((query: string) => ({
      matches: query.includes("768"),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    mount();
    expect(shell().dataset.mode).toBe("tablet");
    expect(handle().getAttribute("aria-valuenow")).toBe("64");
    key(handle(), "End");
    expect(JSON.parse(window.localStorage.getItem("ductura-traka")!)).toEqual({ w: 300, siroka: true });
  });

  it("on a phone there is no handle; an edge swipe to the right opens the drawer, Esc closes it", () => {
    const { side } = mount();
    expect(shell().dataset.mode).toBe("mobile");
    expect(host.querySelector('[role="separator"]')).toBeNull();
    const edge = host.querySelector("[aria-hidden='true']:not(svg):not(span)")!;
    expect(edge).not.toBeNull();
    act(() => { edge.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, clientX: 2, clientY: 100 })); });
    act(() => { edge.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: 200, clientY: 104 })); });
    act(() => { edge.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX: 200, clientY: 104 })); });
    expect(side.dataset.open).toBe("true");
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(side.dataset.open).toBe("false");
  });

  it("has no axe findings on the desktop", async () => {
    wide = true;
    mount();
    const result = await axe.run(host, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });
});

describe("VIZ-MOB-TRAKA-1: the one row at 640 px and below (Figma 451:975)", () => {
  it("names the page with aria-current and leads back to the parent by name", () => {
    mount({ title: "Moji kolegiji", back: { href: "/zadaci", label: `${uiMessagesHr.sideShell.back}: Moji zadaci` } });
    const side = host.querySelector("aside")!;
    expect(side.dataset.here).toBe("true");
    const title = side.querySelector('[aria-current="page"]:not(a)')!;
    expect(title.textContent).toBe("Moji kolegiji");
    const back = side.querySelector<HTMLAnchorElement>('a[aria-label="Natrag: Moji zadaci"]')!;
    expect(back.getAttribute("href")).toBe("/zadaci");
    expect(back.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });
  it("keeps the menu's name Izbornik and shows no row without a title", () => {
    const { side, menu } = mount();
    expect(side.dataset.here).toBeUndefined();
    expect(menu.textContent).toBe("Izbornik");
    expect(side.querySelector("a[aria-label^='Natrag']")).toBeNull();
  });
  it("has no back link on the role's home", () => {
    const { side } = mount({ title: "Moji zadaci", back: null });
    expect(side.querySelector("a[aria-label^='Natrag']")).toBeNull();
    expect(side.querySelector('[aria-current="page"]:not(a)')?.textContent).toBe("Moji zadaci");
  });
  it("passes axe with the row", async () => {
    mount({ title: "Moji kolegiji", back: { href: "/zadaci", label: "Natrag: Moji zadaci" } });
    const result = await axe.run(host, { rules: { region: { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });
});
