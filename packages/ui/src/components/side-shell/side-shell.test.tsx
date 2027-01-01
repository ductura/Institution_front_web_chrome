// @vitest-environment jsdom
import axe from "axe-core";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { uiMessagesEn, uiMessagesHr } from "../../i18n/catalogue";
import { browserStorage, DEFAULT_DISPLAY, saveDisplay } from "../../theme/display";
import { SideShell, initialsOf, type SideShellProps } from "./SideShell";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Invented navigation only; the words are the prototype's (Ductura_student.html shell()).
const ITEMS = [
  { href: "/student/moji-zadaci", label: "Moji zadaci" },
  { href: "/student/moji-kolegiji", label: "Moji kolegiji" },
  { href: "/student/upis-u-kolegij", label: "Upis u kolegij" },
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

function shell(props: Partial<SideShellProps> = {}) {
  return (
    <SideShell role="student" name="Ductura" homeHref="/student/moji-zadaci" homeLabel={uiMessagesHr.sideShell.home.student}
      sideLabel="Bočna navigacija" navLabel="Radni prostor" items={ITEMS} current="/student/moji-zadaci"
      menuLabel={uiMessagesHr.sideShell.menu} themeLabel="Promijeni svijetlu ili tamnu temu"
      links={[{ href: "/kako-radi", label: "Kako Ductura radi" }]}
      account={<button type="button">Odjava</button>} {...props}>
      <h1>Vaš studentski prostor</h1>
    </SideShell>
  );
}

/** The first paint, before the shell knows its mode: what a phone without JavaScript keeps. */
function firstPaint(props: Partial<SideShellProps> = {}) {
  const at = document.createElement("div");
  at.innerHTML = renderToStaticMarkup(shell(props));
  return at;
}

function mount(props: Partial<SideShellProps> = {}) {
  host = document.createElement("div");
  document.body.append(host);
  // jsdom does not navigate; the shell's own click handling still runs.
  host.addEventListener("click", (event) => event.preventDefault());
  root = createRoot(host);
  act(() => root!.render(shell(props)));
  const side = host.querySelector("aside")!;
  const menu = [...host.querySelectorAll("button")].find((b) => b.textContent === "Izbornik" || /izbornik$/i.test(b.getAttribute("aria-label") ?? ""))!;
  return { side, menu };
}

// DIZ-TRAKA-TABLET (Daniel 8. 12.): the phone has the rail's avatar and its menu too, so these find them in either mode.
const accountButton = () => [...host.querySelectorAll<HTMLButtonElement>("aside button[aria-controls]")].find((b) => b.textContent !== "Izbornik" && b.closest("nav") === null)!;
// TEMA-1: the theme is the "Okvir" switch (Grafit / Svijetli), a group of two pressed buttons.
const themeSwitch = (root: ParentNode = host) => root.querySelector<HTMLElement>("[data-theme-switch]");
const pressedTheme = (root: ParentNode = host) => themeSwitch(root)?.querySelector('button[aria-pressed="true"]')?.textContent;
const themeOption = (name: string, root: ParentNode = host) =>
  [...(themeSwitch(root)?.querySelectorAll<HTMLButtonElement>("button") ?? [])].find((b) => b.textContent === name)!;

describe("SideShell (the prototypes' shell, VIZ-0)", () => {
  it("has the prototype's parts: the D mark home, the navigation with the current page, the foot and the main", () => {
    const { side } = mount();
    const brand = side.querySelector("a")!;
    expect(brand.getAttribute("aria-label")).toBe("Ductura, studentska početna");
    expect(brand.getAttribute("href")).toBe("/student/moji-zadaci");
    expect(brand.textContent).toBe("Ductura");
    expect(brand.querySelector("svg")?.getAttribute("width")).toBe("28");
    const nav = side.querySelector("nav")!;
    expect(nav.getAttribute("aria-label")).toBe("Radni prostor");
    expect([...nav.querySelectorAll("a")].map((a) => a.textContent)).toEqual(["Moji zadaci", "Moji kolegiji", "Upis u kolegij"]);
    expect(nav.querySelector('[aria-current="page"]')?.textContent).toBe("Moji zadaci");
    expect(themeSwitch()?.querySelector('[role="group"]')?.getAttribute("aria-label")).toBe("Okvir");
    expect(pressedTheme()).toBe("Grafit");
    expect(host.querySelector("main#sadrzaj")?.getAttribute("tabindex")).toBe("-1");
    expect(host.querySelector("[data-shell-role]")?.getAttribute("data-shell-role")).toBe("student");
  });

  it("lets the app make the mark another control (it asks to sign out), with the mark's class and content", () => {
    const asked = vi.fn();
    const { side } = mount({
      brand: (className, content) => <button type="button" className={className} aria-label="Ductura, Odjava" onClick={asked}>{content}</button>,
    });
    const head = side.firstElementChild!;
    expect(head.querySelector("a")).toBeNull();
    const brand = head.querySelector("button")!;
    expect(brand.getAttribute("aria-label")).toBe("Ductura, Odjava");
    expect(brand.textContent).toBe("Ductura");
    expect(brand.querySelector("svg")?.getAttribute("width")).toBe("28");
    act(() => brand.click());
    expect(asked).toHaveBeenCalledOnce();
  });

  it("shows the institution's name under the person in the account menu when there is one", () => {
    mount({ context: "Ogledni fakultet", person: { name: "Ana Ivić", role: "Student" } });
    act(() => accountButton().click());
    const menu = host.querySelector<HTMLElement>(`#${CSS.escape(accountButton().getAttribute("aria-controls")!)}`)!;
    expect(menu.firstElementChild?.textContent).toContain("Ogledni fakultet");
  });

  it("marks the teacher's frame, which the tokens widen (prototype.css)", () => {
    mount({ role: "teacher" });
    expect(host.querySelector("[data-shell-role]")?.getAttribute("data-shell-role")).toBe("teacher");
  });

  it("keeps a single bell in the student task dock and leaves the drawer accessible", () => {
    const { side } = mount({
      taskDock: true, settingsCenter: "account", profile: { label: "Profil", href: "/profil" },
      tools: <button data-rail-art="bell">Obavijesti</button>,
      items: [...ITEMS, { href: "/student/nastavi-pisati", label: "Nastavi pisati" }],
    });
    const dock = side.querySelector('nav[aria-label="Studentska navigacija"]')!;
    expect(dock.querySelector('[aria-current="page"]')?.textContent).toBe("Zadaci");
    expect(Array.from(dock.querySelectorAll("a"), link => link.getAttribute("href"))).toEqual([
      "/student/moji-zadaci", "/student/moji-kolegiji", "/student/nastavi-pisati",
    ]);
    const menu = Array.from(dock.querySelectorAll("button")).find(button => button.textContent === "Profil")!;
    expect(menu.getAttribute("aria-expanded")).toBe("false");
    expect(host.querySelectorAll('[data-rail-art="bell"]')).toHaveLength(1);
    act(() => menu.click());
    expect(menu.getAttribute("aria-expanded")).toBe("true");
    expect(side.dataset.open).toBe("true");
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

  it("keyboard activation of Izbornik focuses the current destination, or the first when absent", () => {
    const { side, menu } = mount({ current: ITEMS[1]!.href });
    menu.focus();
    act(() => menu.click());
    expect(document.activeElement).toBe(side.querySelector('nav a[aria-current="page"]'));
    act(() => menu.click());
    act(() => root!.render(shell({ current: "/student/drugo" })));
    act(() => menu.click());
    expect(document.activeElement).toBe(side.querySelector("nav a"));
  });

  it("names the person at the drawer's foot and reads the page's theme when the account menu opens", () => {
    document.documentElement.setAttribute("data-theme", "light");
    const { side, menu } = mount({ person: { name: "Ana Ivić", role: "Student" } });
    act(() => menu.click());
    expect(accountButton().textContent).toContain("Ana IvićStudent");
    expect(side.querySelector("nav")?.compareDocumentPosition(accountButton())).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    act(() => accountButton().click());
    const menuId = accountButton().getAttribute("aria-controls")!;
    expect(pressedTheme(host.querySelector(`#${CSS.escape(menuId)}`)!)).toBe("Svijetli");
    document.documentElement.removeAttribute("data-theme");
  });

  it("closes the account menu when Izbornik opens or closes the drawer", () => {
    const { menu } = mount({ person: { name: "Ana Ivić", role: "Student" } });
    act(() => accountButton().click());
    expect(accountButton().getAttribute("aria-expanded")).toBe("true");
    act(() => menu.click());
    expect(accountButton().getAttribute("aria-expanded")).toBe("false");
  });

  it("dismisses the account menu when rotating into or out of the phone drawer", () => {
    const { menu } = mount({ title: "Moji zadaci", person: { name: "Ana Ivić", role: "Student" } });
    act(() => menu.click());
    for (const nextWide of [true, false]) {
      act(() => accountButton().click());
      expect(accountButton().getAttribute("aria-expanded")).toBe("true");
      const panel = document.getElementById(accountButton().getAttribute("aria-controls")!)!;
      act(() => panel.querySelector<HTMLElement>("a[href], button")!.focus());
      wide = nextWide;
      act(() => listeners.forEach((fn) => fn()));
      expect(document.activeElement).toBe(nextWide ? accountButton() : menu);
      expect(menu.getAttribute("aria-expanded")).toBe("false");
      expect(accountButton().getAttribute("aria-expanded")).toBe("false");
    }
  });

  it("following a link closes it, and so does a window that grows to 641 px", () => {
    const { side, menu } = mount();
    act(() => menu.click());
    act(() => side.querySelectorAll("nav a")[1]!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
    expect(side.dataset.open).toBe("false");
    act(() => menu.click());
    wide = true;
    act(() => listeners.forEach((fn) => fn()));
    expect(side.dataset.open).toBe("false");
  });

  it("Svijetli sets the theme on <html> and keeps it, Grafit brings the dark back", () => {
    mount();
    document.documentElement.setAttribute("data-theme", "dark");
    act(() => themeOption("Svijetli").click());
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(window.localStorage.getItem("ductura.theme")).toBe("light");
    expect(pressedTheme()).toBe("Svijetli");
    act(() => themeOption("Grafit").click());
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(window.localStorage.getItem("ductura.theme")).toBe("dark");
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

  it("scales with a wide window, but a page with fixedScale keeps 1 (DIZ-TECNA-LJESTVICA)", () => {
    const size = { w: window.innerWidth, h: window.innerHeight };
    Object.assign(window, { innerWidth: 2560, innerHeight: 1160 });
    try {
      wide = true;
      mount();
      expect(shell().style.getPropertyValue("--page-scale")).toBe("2");
      expect(document.documentElement.style.getPropertyValue("--page-scale")).toBe("2");
      act(() => root?.unmount());
      host.remove();
      mount({ fixedScale: true });
      expect(shell().style.getPropertyValue("--page-scale")).toBe("1");
      expect(document.documentElement.style.getPropertyValue("--page-scale")).toBe("");
    } finally {
      Object.assign(window, { innerWidth: size.w, innerHeight: size.h });
    }
  });

  it("multiplies the window scale by the kept text size, and follows a change at once (STU-POSTAVKE-PRIKAZA)", () => {
    const size = { w: window.innerWidth, h: window.innerHeight };
    Object.assign(window, { innerWidth: 2560, innerHeight: 1160 });
    localStorage.setItem("ductura.display.v1", JSON.stringify({ textSize: "115", contrast: "more" }));
    try {
      wide = true;
      mount();
      expect(shell().style.getPropertyValue("--page-scale")).toBe("2.3");
      expect(document.documentElement.getAttribute("data-display-contrast")).toBe("more");
      act(() => saveDisplay({ ...DEFAULT_DISPLAY, textSize: "130" }, browserStorage));
      expect(shell().style.getPropertyValue("--page-scale")).toBe("2.6");
      expect(document.documentElement.hasAttribute("data-display-contrast")).toBe(false);
      act(() => root?.unmount());
      host.remove();
      mount({ fixedScale: true });
      expect(shell().style.getPropertyValue("--page-scale")).toBe("1");
    } finally {
      localStorage.removeItem("ductura.display.v1");
      Object.assign(window, { innerWidth: size.w, innerHeight: size.h });
    }
  });

  it("marks every shell for the wider spacing, also an operator's without a role (STU-POSTAVKE-PRIKAZA-2)", () => {
    mount({ role: null });
    expect(host.querySelector("[data-shell-role]")).toBeNull();
    expect(host.querySelector("[data-shell]")?.querySelector("main#sadrzaj")).not.toBeNull();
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

  it("[ folds and widens the rail from the side bar only, not from the page, while typing or with a modifier", () => {
    wide = true;
    mount();
    const fold = host.querySelector<HTMLElement>('[aria-keyshortcuts="["]')!;
    expect(fold).not.toBeNull();
    key(document.body, "[");
    expect(handle().getAttribute("aria-valuenow")).toBe("232");
    key(fold, "[");
    expect(handle().getAttribute("aria-valuenow")).toBe("64");
    key(fold, "[");
    expect(handle().getAttribute("aria-valuenow")).toBe("232");
    const field = document.createElement("input");
    document.body.append(field);
    key(field, "[");
    expect(handle().getAttribute("aria-valuenow")).toBe("232");
    field.remove();
    act(() => { fold.dispatchEvent(new KeyboardEvent("keydown", { key: "[", ctrlKey: true, bubbles: true, cancelable: true })); });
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
      matches: query.includes("641"),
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
    mount({ title: "Moji kolegiji", back: { href: "/student/moji-zadaci", label: `${uiMessagesHr.sideShell.back}: Moji zadaci` } });
    const side = host.querySelector("aside")!;
    expect(side.dataset.here).toBe("true");
    const title = side.querySelector('[aria-current="page"]:not(a)')!;
    expect(title.textContent).toBe("Moji kolegiji");
    const back = side.querySelector<HTMLAnchorElement>('a[aria-label="Natrag: Moji zadaci"]')!;
    expect(back.getAttribute("href")).toBe("/student/moji-zadaci");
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
    mount({ title: "Moji kolegiji", back: { href: "/student/moji-zadaci", label: "Natrag: Moji zadaci" } });
    const result = await axe.run(host, { rules: { region: { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });
});

describe("VIZ-TRAKA-VAL-A: header, group, badge, avatar menu, hint and marks", () => {
  const OSTALO = [
    ...ITEMS,
    { href: "/student/upitnici", label: "Upitnici", group: "more" as const },
    { href: "/student/dnevnik-prakse", label: "Dnevnik prakse", group: "more" as const },
  ];
  const side = () => host.querySelector("aside")!;
  const title = () => host.querySelector<HTMLButtonElement>("nav button[aria-controls]")!;
  const avatar = () => [...host.querySelectorAll<HTMLButtonElement>("aside button[aria-controls]")].find((b) => b.textContent !== "Izbornik" && b.closest("nav") === null)!;

  beforeEach(() => {
    window.localStorage.clear();
    Element.prototype.setPointerCapture = vi.fn();
    wide = true;
  });

  it("shows the institution under the word in the header, and no row without a name", () => {
    mount({ context: "Ogledni fakultet" });
    const inst = side().querySelector("p")!;
    expect(inst.textContent).toBe("Ogledni fakultet");
    expect(side().firstElementChild?.contains(inst)).toBe(true);
    act(() => root!.unmount());
    host.remove();
    mount({ context: null });
    expect(side().querySelector("p")).toBeNull();
  });

  it("folds the places of the group Ostalo under a title with aria-expanded; the open page opens it", () => {
    mount({ items: OSTALO });
    expect(title().textContent).toBe("Ostalo");
    expect(title().getAttribute("aria-expanded")).toBe("false");
    const body = host.querySelector<HTMLElement>(`#${CSS.escape(title().getAttribute("aria-controls")!)}`)!;
    expect(body.hasAttribute("inert")).toBe(true);
    const main = body.previousElementSibling!;
    expect(main.hasAttribute("inert")).toBe(false);
    act(() => title().click());
    expect(title().getAttribute("aria-expanded")).toBe("true");
    expect(body.hasAttribute("inert")).toBe(false);
    // O3 (Daniel 3. 12.): the main places step aside and the same button, now "Natrag", brings them back.
    expect(main.hasAttribute("inert")).toBe(true);
    expect(title().textContent).toBe("Natrag");
    expect(title().getAttribute("aria-label")).toBe("Natrag");
    act(() => title().click());
    expect(main.hasAttribute("inert")).toBe(false);
    expect(title().textContent).toBe("Ostalo");
    act(() => root!.unmount());
    host.remove();
    mount({ items: OSTALO, current: "/student/upitnici" });
    expect(title().getAttribute("aria-expanded")).toBe("true");
  });

  // DIZ-IZBORNIK-ULAZI: neighbouring places of one section form a group under its name inside Ostalo.
  it("puts the places of one section in a group named by it, and the rest stay plain rows", () => {
    mount({ items: [
      ...ITEMS,
      { href: "/student/upitnici", label: "Upitnici", group: "more" as const },
      { href: "/student/gradivo-za-kodiranje", label: "Gradivo za kodiranje", group: "more" as const, section: "Kodiranje" },
      { href: "/student/izvoz-kodiranja", label: "Izvoz kodiranja", group: "more" as const, section: "Kodiranje" },
    ], current: "/student/izvoz-kodiranja" });
    const body = host.querySelector<HTMLElement>(`#${CSS.escape(title().getAttribute("aria-controls")!)}`)!;
    const group = body.querySelector<HTMLElement>('[role="group"]')!;
    expect(group.getAttribute("aria-label")).toBe("Kodiranje");
    expect([...group.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(["/student/gradivo-za-kodiranje", "/student/izvoz-kodiranja"]);
    expect(group.querySelector('[aria-current="page"]')?.getAttribute("href")).toBe("/student/izvoz-kodiranja");
    expect(body.querySelectorAll('[role="group"]')).toHaveLength(1);
    expect(body.querySelector(':scope > a[href="/student/upitnici"]')).not.toBeNull();
  });

  it("shows the person's pins as a named group between the places and Ostalo, and nothing while none is pinned", () => {
    mount({ items: OSTALO });
    expect(host.querySelector('nav [role="group"]')).toBeNull();
    act(() => root!.unmount());
    host.remove();
    mount({ items: OSTALO, pins: [{ href: "/student/radni-prostor/1", label: "Moj seminar" }], current: "/student/radni-prostor/1" });
    const group = host.querySelector<HTMLElement>('nav [role="group"]')!;
    expect(group.getAttribute("aria-label")).toBe("Prikvačeno");
    expect(group.querySelector("a")?.getAttribute("href")).toBe("/student/radni-prostor/1");
    expect(group.querySelector("a")?.getAttribute("aria-current")).toBe("page");
    expect(group.compareDocumentPosition(title()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Without Ostalo the pins still close the places.
    act(() => root!.unmount());
    host.remove();
    mount({ pins: [{ href: "/student/radni-prostor/1", label: "Moj seminar" }] });
    expect(host.querySelector('nav [role="group"] a')?.textContent).toContain("Moj seminar");
  });

  it("marks each pin with the letters of its title on its own tone, hidden from the screen reader", () => {
    mount({ pins: [{ href: "/student/radni-prostor/1", label: "Moj seminar" }, { href: "/student/radni-prostor/2", label: "Završni rad: mreže" }] });
    const marks = [...host.querySelectorAll<HTMLElement>('nav [role="group"] a [data-tone]')];
    expect(marks.map((mark) => mark.textContent)).toEqual(["MS", "ZM"]);
    expect(new Set(marks.map((mark) => mark.dataset.tone)).size).toBe(2);
    expect(marks.every((mark) => mark.getAttribute("aria-hidden") === "true")).toBe(true);
  });

  it("moves a pin with Alt and an arrow, unpins it with Delete or its button, and says what happened", () => {
    const moves: Array<[number, number]> = [];
    const removed: number[] = [];
    const pins = [{ href: "/student/radni-prostor/1", label: "Moj seminar" }, { href: "/student/radni-prostor/2", label: "Moj esej" }];
    mount({ pins, onPinMove: (from, to) => moves.push([from, to]), onPinRemove: (index) => removed.push(index) });
    const links = [...host.querySelectorAll<HTMLElement>('nav [role="group"] a')];
    const press = (el: Element, key: string, altKey = false) => act(() => { el.dispatchEvent(new KeyboardEvent("keydown", { key, altKey, bubbles: true, cancelable: true })); });
    expect(document.getElementById(links[0]!.getAttribute("aria-describedby")!)?.textContent).toContain("Alt");
    press(links[1]!, "ArrowUp", true);
    expect(moves).toEqual([[1, 0]]);
    expect(host.querySelector('[aria-live="polite"]')?.textContent).toBe("Moj esej, mjesto 1 od 2");
    press(links[0]!, "ArrowUp", true); // the first goes no higher
    expect(moves).toEqual([[1, 0]]);
    press(links[0]!, "Delete");
    expect(removed).toEqual([0]);
    expect(host.querySelector('[aria-live="polite"]')?.textContent).toBe("Otkvačeno: Moj seminar");
    act(() => host.querySelector<HTMLButtonElement>('button[aria-label="Otkvači: Moj esej"]')!.click());
    expect(removed).toEqual([0, 1]);
    // Only Delete unpins, as the hint says; Backspace does nothing.
    press(links[1]!, "Backspace");
    expect(removed).toEqual([0, 1]);
    expect(document.getElementById(links[0]!.getAttribute("aria-describedby")!)?.textContent).not.toContain("Backspace");
  });

  it("keeps the group folded in the phone's drawer (only the narrow rail shows its places always)", () => {
    wide = false; // no min-width query matches: the phone
    mount({ items: OSTALO });
    expect(title().getAttribute("aria-expanded")).toBe("false");
    const body = host.querySelector<HTMLElement>(`#${CSS.escape(title().getAttribute("aria-controls")!)}`)!;
    expect(body.hasAttribute("inert")).toBe(true);
    act(() => title().click());
    expect(body.hasAttribute("inert")).toBe(false);
  });

  it("draws the avatar as the initials, or the own photo, with the status in its corner and in words (avatar B)", () => {
    mount({ person: { name: "Ana Ivić", role: "Student" } });
    const face = () => avatar().firstElementChild as HTMLElement;
    expect(face().textContent).toBe("AI");
    expect(face().querySelector("[data-tone]")).toBeNull();
    act(() => root!.unmount());
    host.remove();
    mount({ person: { name: "Ana Ivić", role: "Student", photo: "/slika.png", status: { tone: "busy", label: "Zauzeta" } } });
    expect(face().querySelector("img")?.getAttribute("alt")).toBe("");
    expect(face().querySelector("[data-tone]")?.getAttribute("data-tone")).toBe("busy");
    expect(avatar().textContent).toContain(", Zauzeta");
    act(() => face().querySelector("img")!.dispatchEvent(new Event("error")));
    expect(face().textContent).toBe("AI");
  });

  it("shows no group title when no place is grouped", () => {
    mount();
    expect(host.querySelector("nav button")).toBeNull();
  });

  it("writes the badge's number (99+ above 99) and says it in words for assistive technology", () => {
    mount({ items: [{ href: "/student/moji-zadaci", label: "Moji zadaci", count: 120 }, { href: "/student/upis-u-kolegij", label: "Upis u kolegij", count: 0 }] });
    const links = host.querySelectorAll("nav a");
    expect(links[0]!.querySelector("[data-num='new']")?.textContent).toBe("99+");
    expect(links[0]!.textContent).toContain("nepročitano");
    expect(links[1]!.querySelector("[data-num]")).toBeNull();
  });

  it("opens the avatar menu with the links and the theme, flips the theme, and Esc closes it", () => {
    mount({ person: { name: "Ana Ivić", role: "Student" } });
    expect(avatar().textContent).toContain("Ana Ivić");
    expect(avatar().textContent).toContain("Student");
    expect(avatar().getAttribute("aria-expanded")).toBe("false");
    document.documentElement.setAttribute("data-theme", "dark");
    act(() => avatar().click());
    expect(avatar().getAttribute("aria-expanded")).toBe("true");
    const menu = host.querySelector<HTMLElement>(`#${CSS.escape(avatar().getAttribute("aria-controls")!)}`)!;
    expect(menu.hasAttribute("inert")).toBe(false);
    expect([...menu.querySelectorAll("a")].map((a) => a.textContent)).toEqual(["Kako Ductura radi"]);
    expect(menu.textContent).toContain("Odjava");
    expect(themeSwitch(menu)?.textContent).toContain("Okvir");
    expect(pressedTheme(menu)).toBe("Grafit");
    act(() => themeOption("Svijetli", menu).click());
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    expect(pressedTheme(menu)).toBe("Svijetli");
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(avatar().getAttribute("aria-expanded")).toBe("false");
    expect(menu.hasAttribute("inert")).toBe(true);
    expect(document.activeElement).toBe(avatar());
  });

  it("walks the account menu with the arrow keys, Home and End; Esc closes it and gives the focus back", () => {
    mount({ person: { name: "Ana Ivić", role: "Student" }, profile: { href: "/profil", label: "Postavke profila" } });
    const key = (target: Element, name: string) => act(() => { target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })); });
    key(avatar(), "ArrowDown");
    expect(avatar().getAttribute("aria-expanded")).toBe("true");
    const menu = host.querySelector<HTMLElement>(`#${CSS.escape(avatar().getAttribute("aria-controls")!)}`)!;
    const rows = [...menu.querySelectorAll<HTMLElement>("a, button")];
    expect(document.activeElement).toBe(rows[0]);
    key(rows[0]!, "ArrowDown");
    expect(document.activeElement).toBe(rows[1]);
    key(rows[1]!, "End");
    expect(document.activeElement).toBe(rows.at(-1));
    key(rows.at(-1)!, "ArrowDown");
    expect(document.activeElement).toBe(rows[0]);
    key(rows[0]!, "Escape");
    expect(avatar().getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(avatar());
  });

  it("leaves the keys of a dialog opened from the account menu to the dialog", () => {
    mount({
      person: { name: "Ana Ivić", role: "Student" },
      account: <><button type="button">Odjava</button><dialog open><input aria-label="Opis" /><button type="button">Zatvori</button></dialog></>,
    });
    const press = (target: Element, name: string) => {
      const event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true });
      act(() => { target.dispatchEvent(event); });
      return event;
    };
    act(() => avatar().click());
    const field = host.querySelector<HTMLInputElement>("dialog input")!;
    field.focus();
    expect(press(field, "ArrowDown").defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(field);
    expect(press(field, "Escape").defaultPrevented).toBe(false);
    expect(avatar().getAttribute("aria-expanded")).toBe("true");
  });

  it("walks the places with the arrow keys, and Esc in Ostalo brings the main places back", () => {
    mount({ items: OSTALO });
    const key = (target: Element, name: string) => act(() => { target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })); });
    const links = () => [...host.querySelectorAll<HTMLElement>("nav a")].filter((a) => a.closest("[inert]") === null);
    links()[0]!.focus();
    key(links()[0]!, "ArrowDown");
    expect(document.activeElement).toBe(links()[1]);
    key(links()[1]!, "ArrowUp");
    key(links()[0]!, "ArrowUp");
    expect(document.activeElement).toBe(title());
    act(() => title().click());
    expect(title().getAttribute("aria-expanded")).toBe("true");
    key(links()[0]!, "Escape");
    expect(title().getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(title());
  });

  it("lays the account menu out as M3 C: the person on top, the profile and the theme first, the icons, Odjava at the end", () => {
    const account = vi.fn((className: string | undefined, art: ReactNode | null) => <button type="button" className={className}>{art}<span>Odjava</span></button>);
    document.documentElement.setAttribute("data-theme", "dark"); // before mount: the switch reads the page's theme when it mounts
    mount({
      person: { name: "Ana Ivić", role: "Student", status: { tone: "online", label: "Na mreži" } }, context: "Ogledni fakultet",
      profile: { href: "/profil", label: "Postavke profila" },
      help: (linkClass, art) => <button type="button" className={linkClass}>{art}<span>Prijavi problem</span></button>,
      account,
    });
    act(() => avatar().click());
    const menu = host.querySelector<HTMLElement>(`#${CSS.escape(avatar().getAttribute("aria-controls")!)}`)!;
    const top = menu.firstElementChild as HTMLElement;
    expect(top.textContent).toContain("Ana Ivić");
    expect(top.textContent).toContain("Ogledni fakultet");
    expect(top.querySelector("[data-size='large'] [data-tone='online']")).not.toBeNull();
    const rows = [...menu.querySelectorAll<HTMLElement>("a, button")].map((row) => row.textContent);
    expect(rows).toEqual(["Postavke profila", "Grafit", "Svijetli", "Kako Ductura radi", "Prijavi problem", "Odjava"]);
    expect(pressedTheme(menu)).toBe("Grafit");
    // Every row has its icon; the frame switch has the moon and the sun.
    expect(menu.querySelectorAll("a svg, button svg")).toHaveLength(6);
    expect(account).toHaveBeenCalledWith(expect.any(String), expect.anything());
    expect(menu.lastElementChild?.textContent).toBe("Odjava");
  });

  it("puts the profile first among the first paint's quiet links and gives Odjava no menu class there", () => {
    const account = vi.fn((className: string | undefined) => <button type="button" className={className}>Odjava</button>);
    const at = firstPaint({ profile: { href: "/profil", label: "Postavke profila" }, account });
    const quiet = [...at.querySelectorAll<HTMLAnchorElement>("aside a")].filter((a) => a.textContent === "Postavke profila" || a.textContent === "Kako Ductura radi");
    expect(quiet.map((a) => a.textContent)).toEqual(["Postavke profila", "Kako Ductura radi"]);
    expect(account).toHaveBeenLastCalledWith(undefined, null);
  });

  it("takes the institution, the links and Odjava out of the foot on the rail and the phone; the first paint keeps them", () => {
    mount({ context: "Ogledni fakultet" });
    expect(host.querySelector('[data-theme-switch][title^="Promijeni"]')).toBeNull();
    expect(side().querySelector(".izb, [role='group'] a")?.textContent).toBe("Kako Ductura radi");
    wide = false;
    act(() => root!.unmount());
    host.remove();
    mount({ context: "Ogledni fakultet" });
    expect(host.querySelector('[data-theme-switch][title^="Promijeni"]')).toBeNull();
    expect(side().querySelector("[role='group'] a")?.textContent).toBe("Kako Ductura radi");
    const at = firstPaint({ context: "Ogledni fakultet" });
    expect(at.querySelector('[data-theme-switch][title^="Promijeni"]')).not.toBeNull();
    expect(at.querySelector("aside p")?.textContent).toBe("Ogledni fakultet");
  });

  it("shows the handle's hint after half a second at rest, not before, and the marks while dragging", () => {
    vi.useFakeTimers();
    try {
      mount();
      const handle = host.querySelector<HTMLElement>('[role="separator"]')!;
      const marks = () => host.querySelector<HTMLElement>("[data-show]") ?? host.querySelectorAll<HTMLElement>("[aria-hidden='true']")[0]!;
      act(() => { handle.dispatchEvent(new MouseEvent("pointerover", { bubbles: true })); handle.dispatchEvent(new MouseEvent("pointerenter")); });
      act(() => { vi.advanceTimersByTime(400); });
      expect(handle.dataset.hint).toBeUndefined();
      act(() => { vi.advanceTimersByTime(150); });
      expect(handle.dataset.hint).toBe("true");
      expect(handle.textContent).toBe("Povuci za širinu, dvaput klikni za zadanu");
      act(() => { handle.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 232 })); });
      expect(handle.dataset.hint).toBeUndefined();
      expect(marks()).not.toBeNull();
      expect(host.querySelectorAll("[data-show='true']").length).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("marks the handle while the magnet holds 232 px", () => {
    mount();
    const handle = host.querySelector<HTMLElement>('[role="separator"]')!;
    expect(handle.dataset.snap).toBe("true");
    act(() => { handle.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true, cancelable: true })); });
    expect(handle.dataset.snap).toBeUndefined();
  });

  it("makes the letters of the avatar from the first and the last word of the name", () => {
    expect(initialsOf("Ana Ivić")).toBe("AI");
    expect(initialsOf("  Ana Marija Horvat ")).toBe("AH");
    expect(initialsOf("Ana")).toBe("A");
    expect(initialsOf("  ")).toBe("");
  });

  it("has no axe findings with the group and the open avatar menu", async () => {
    mount({ items: OSTALO, person: { name: "Ana Ivić", role: "Student" }, context: "Ogledni fakultet" });
    act(() => avatar().click());
    const result = await axe.run(host, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });
});
it("opens the account center from appearance and leaves a nested dialog alone", async () => {
  const modal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal");
  const dismiss = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "close");
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable:true, value(this: HTMLDialogElement) { this.open = true; } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable:true, value(this: HTMLDialogElement) { this.open = false; } });
  const visit = () => window.dispatchEvent(new Event("ductura:settings-center", { cancelable:true }));
  try {
    mount({ profile: { href: "/profil", label: "Profil" }, settingsCenter: "preview" });
    const nested = host.appendChild(document.createElement("dialog"));
    nested.open = true;
    act(() => { expect(visit()).toBe(true); });
    nested.remove();
    await act(async () => { expect(visit()).toBe(false); await import("./AccountCenter"); });
    expect(host.querySelector("[data-settings-center=active] dialog[open]")).not.toBeNull();
    expect(host.querySelectorAll("dialog[open]")).toHaveLength(1);
  } finally {
    act(() => root?.unmount());
    root = null;
    if (modal) Object.defineProperty(HTMLDialogElement.prototype, "showModal", modal);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
    if (dismiss) Object.defineProperty(HTMLDialogElement.prototype, "close", dismiss);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
  }
});
