// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { browserStorage, DEFAULT_DISPLAY, DISPLAY_KEY, parseDisplay, readDisplay, saveDisplay } from "@ductura/ui";
import { DisplaySettings } from "./DisplaySettings";

vi.mock("./Appearance", () => ({ AppearanceButton: () => null, ProfileAppearance: () => null }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const html = document.documentElement;
let host: HTMLElement;
let root: Root;
const mount = () => act(() => root.render(h(DisplaySettings)));
const group = (name: string) => host.querySelector(`[role="group"][aria-label="${name}"]`)!;
const option = (name: string, label: string) => [...group(name).querySelectorAll("button")].find((b) => b.textContent === label)!;
const pressed = (name: string) => [...group(name).querySelectorAll('button[aria-pressed="true"]')].map((b) => b.textContent);
const click = (name: string, label: string) => act(() => option(name, label).click());

beforeEach(() => {
  localStorage.clear();
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  localStorage.clear();
  for (const name of ["data-display-motion", "data-display-contrast", "data-display-spacing", "data-theme"]) html.removeAttribute(name);
});

describe("DisplaySettings", () => {
  it("shows what this browser keeps", () => {
    localStorage.setItem(DISPLAY_KEY, JSON.stringify({ textSize: "115", motion: "reduce", contrast: "more", spacing: "wide" }));
    mount();
    expect(["Veličina slova", "Kretanje", "Kontrast", "Razmak redaka i slova"].map(pressed)).toEqual([["115 %"], ["Smanjeno"], ["Jači"], ["Veći"]]);
  });

  it("keeps and applies each choice at once, and only that one", () => {
    mount();
    click("Kretanje", "Smanjeno");
    expect(parseDisplay(localStorage.getItem(DISPLAY_KEY))).toEqual({ ...DEFAULT_DISPLAY, motion: "reduce" });
    expect(html.getAttribute("data-display-motion")).toBe("reduce");
    click("Razmak redaka i slova", "Veći");
    expect(parseDisplay(localStorage.getItem(DISPLAY_KEY))).toEqual({ ...DEFAULT_DISPLAY, motion: "reduce", spacing: "wide" });
    click("Kretanje", "Kao sustav");
    expect(html.hasAttribute("data-display-motion")).toBe(false);
    expect(html.getAttribute("data-display-spacing")).toBe("wide");
    expect(pressed("Kretanje")).toEqual(["Kao sustav"]);
  });

  it("changes the theme with the shell's own switch", () => {
    mount();
    const light = [...host.querySelectorAll<HTMLButtonElement>("[data-theme-switch] button")][1]!;
    act(() => light.click());
    expect(html.getAttribute("data-theme")).toBe("light");
    expect(localStorage.getItem("ductura.theme")).toBe("light");
  });

  it("keeps live panel and other-tab settings when choosing another profile option", () => {
    mount();
    act(() => saveDisplay({ ...DEFAULT_DISPLAY, motion: "reduce" }, browserStorage));
    expect(pressed("Kretanje")).toEqual(["Smanjeno"]);
    const updated = { ...DEFAULT_DISPLAY, motion: "reduce", textSize: "130" };
    act(() => window.dispatchEvent(new StorageEvent("storage", { key: DISPLAY_KEY, newValue: JSON.stringify(updated) })));
    expect(pressed("Veličina slova")).toEqual(["130 %"]);
    click("Kontrast", "Jači");
    expect(readDisplay(browserStorage)).toEqual({ ...updated, contrast: "more" });
  });

  it("still changes this page, theme included, when the browser blocks its storage", () => {
    const own = Object.getOwnPropertyDescriptor(globalThis, "localStorage")!;
    const thrown: unknown[] = [];
    const onError = (event: ErrorEvent) => { event.preventDefault(); thrown.push(event.error); };
    window.addEventListener("error", onError);
    Object.defineProperty(globalThis, "localStorage", { configurable: true, get() { throw new DOMException("blocked", "SecurityError"); } });
    try {
      mount();
      click("Kontrast", "Jači");
      click("Veličina slova", "130 %");
      act(() => [...host.querySelectorAll<HTMLButtonElement>("[data-theme-switch] button")][1]!.click());
      expect(html.getAttribute("data-display-contrast")).toBe("more");
      expect(pressed("Kontrast")).toEqual(["Jači"]);
      expect(pressed("Veličina slova")).toEqual(["130 %"]);
      expect(html.getAttribute("data-theme")).toBe("light");
      expect(thrown).toEqual([]);
    } finally {
      Object.defineProperty(globalThis, "localStorage", own);
      window.removeEventListener("error", onError);
    }
  });
});
