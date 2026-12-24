// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement, act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { DEFAULT_READING_PREFS, READING_PREFS_KEY, createReadingStore } from "../../shared/reading-prefs";
import { ReadingSettingsDialog, chosenRate, readingSettingsAreDefault, resetReadingSettings } from "./ReadingSettingsDialog";
import { readingSettingsHr as t } from "./messages.hr";
import { TYPEWRITER_KEY, forgetTypewriter, getTypewriter, setTypewriter } from "../ogl-alati/typewriter";
import { READ_ALOUD_RATE_KEY, loadReadAloudRate, readAloudRate, saveReadAloudRate } from "./rate-store";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const memory = () => {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
};
const root = () => { const attrs = new Map<string, string>(); return { attrs, setAttribute: (k: string, v: string) => void attrs.set(k, v) }; };

let host: HTMLElement;
beforeEach(() => {
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
  host = document.createElement("div");
  document.body.append(host);
});
afterEach(() => { host.remove(); localStorage.clear(); });

/** Chooses `label` in the native select of the field named `group` (the sample's `.field`: span + select). */
const press = (label: string, group: string) => {
  const field = [...host.querySelectorAll("label")].find((l) => l.querySelector(":scope > span")?.textContent === group);
  const select = field?.querySelector("select");
  const option = select ? [...select.options].find((o) => o.textContent === label) : undefined;
  if (!select || !option) throw new Error(`no option ${label} in ${group}`);
  act(() => { select.value = option.value; select.dispatchEvent(new Event("change", { bubbles: true })); });
};
const pressAction = (label: string) => {
  const button = [...host.querySelectorAll("button")].find((b) => b.textContent === label);
  if (!button) throw new Error(`no button ${label}`);
  act(() => { (button as HTMLButtonElement).click(); });
};
const mount = (store = createReadingStore(localStorage, document.documentElement)) => {
  act(() => { createRoot(host).render(createElement(ReadingSettingsDialog, { open: true, onClose: () => undefined, store })); });
  return store;
};

describe("reading settings dialog (WEB-V20-POSTAVKE-DIJALOG)", () => {
  it("shows the three parts: font, reading mode, read-aloud speed", () => {
    mount();
    expect(host.querySelector("dialog")?.getAttribute("aria-labelledby")).toBeTruthy();
    const names = [...host.querySelectorAll("label.field, label[class*=field]")].map((l) => l.querySelector(":scope > span")?.textContent);
    for (const name of [t.font.label, "Širina retka", t.rate.label]) expect(names).toContain(name);
  });

  it("changing the font, the reading mode and the speed changes the stored settings and <html>", () => {
    const store = mount();
    press(t.font.dyslexia, t.font.label);
    press("Uža", "Širina retka");
    press(t.rate.fast, t.rate.label);
    expect(store.get()).toMatchObject({ font: "dyslexia", width: "narrow" });
    expect(document.documentElement.getAttribute("data-reading-font")).toBe("dyslexia");
    expect(document.documentElement.getAttribute("data-reading-width")).toBe("narrow");
    expect(JSON.parse(localStorage.getItem(READING_PREFS_KEY) ?? "{}")).toMatchObject({ font: "dyslexia", width: "narrow" });
    expect(readAloudRate()).toBe(1.25);
    expect(loadReadAloudRate(localStorage)).toBe(1.25);
  });

  it("\"Zadano\" puts every setting back, in storage and on <html>", () => {
    const store = mount();
    press(t.font.dyslexia, t.font.label);
    press("1,9", t.lineHeight);
    press(t.rate.faster, t.rate.label);
    pressAction(t.reset);
    expect(host.querySelector('[role="status"]')?.textContent).toBe(t.resetDone);
    expect(store.get()).toEqual(DEFAULT_READING_PREFS);
    expect(readAloudRate()).toBe(1);
    expect(localStorage.getItem(READ_ALOUD_RATE_KEY)).toBeNull();
    expect(document.documentElement.getAttribute("data-reading-font")).toBe("standard");
    expect([...host.querySelectorAll("button")].find((b) => b.textContent === t.reset)?.hasAttribute("disabled")).toBe(true);
  });

  it("the dialog has exactly one \"Vrati na zadano\", and it also resets the reading mode", () => {
    const store = mount();
    press(t.font.dyslexia, t.font.label);
    press("Šira", "Širina retka");
    expect([...host.querySelectorAll("button")].filter((b) => b.textContent === "Vrati na zadano")).toHaveLength(1);
    pressAction("Vrati na zadano");
    expect(store.get()).toEqual(DEFAULT_READING_PREFS);
  });

  it("shows the sample's dialog (heading, close X, check marks), the speed note and no word \"poslužitelj\"", () => {
    mount();
    expect(host.querySelector("dialog h2")?.textContent).toBe(t.title);
    expect(host.querySelector('dialog header button[aria-label="Zatvori"] svg[aria-hidden="true"]')).not.toBeNull();
    expect([...host.querySelectorAll("label")].some((l) => l.textContent === t.typewriter && l.querySelector('input[type="checkbox"]'))).toBe(true);
    expect(host.textContent).toContain("Nova brzina vrijedi od sljedeće rečenice.");
    expect(host.querySelector("[class*=field] select, label select")).not.toBeNull();
    expect(host.textContent?.toLowerCase()).not.toContain("poslužitelj");
  });

  it("refuses a value outside the closed sets", () => {
    const store = createReadingStore(memory(), root());
    expect(chosenRate("0.1")).toBeNull();
    expect(chosenRate("nope")).toBeNull();
    expect(chosenRate("")).toBeNull();
    expect(chosenRate("1.25")).toBe(1.25);
    expect(saveReadAloudRate(9, memory())).toBe(false);
    expect(saveReadAloudRate(Number.NaN, memory())).toBe(false);
    expect(store.set("font", "comic" as never)).toEqual(DEFAULT_READING_PREFS);
  });

  it("ignores a bad stored speed and survives blocked storage", () => {
    for (const raw of ["\"fast\"", "2", "0", "{", "null"]) expect(loadReadAloudRate({ getItem: () => raw })).toBe(1);
    const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(loadReadAloudRate(blocked)).toBe(1);
    expect(saveReadAloudRate(1.5, blocked)).toBe(false);
    expect(saveReadAloudRate(1.5, null)).toBe(false);
    const store = createReadingStore(blocked, root());
    expect(() => resetReadingSettings(store)).not.toThrow();
  });

  it("persists separate spacing choices locally and resets all three", () => {
    const store = mount();
    expect(host.textContent).toContain(t.spacing);
    press("1,15", t.lineHeight);
    press("6 pt", "Prije odlomka");
    press("0 pt", "Poslije odlomka");
    const again = createReadingStore(localStorage, document.documentElement);
    expect(again.get()).toMatchObject({ lineHeight: "1.15", paragraphBefore: "6", paragraphGap: "0" });
    expect(document.documentElement.dataset.readingParagraphBefore).toBe("6");
    pressAction(t.reset);
    expect(store.get()).toEqual(DEFAULT_READING_PREFS);
    expect(document.documentElement.dataset.readingParagraphBefore).toBe("standard");
  });

  it("keeps old spacing choices when a prior version did not store a before value", () => {
    localStorage.setItem(READING_PREFS_KEY, JSON.stringify({ lineHeight: "relaxed", paragraphGap: "wide" }));
    const store = mount();
    expect(store.get()).toMatchObject({ lineHeight: "relaxed", paragraphGap: "wide", paragraphBefore: "standard" });
    expect([...host.querySelectorAll("select")].map((s) => s.selectedOptions[0]?.textContent)).toEqual(expect.arrayContaining(["1,9", "14 pt"]));
  });

  it("reports whether everything is at the default", () => {
    expect(readingSettingsAreDefault(DEFAULT_READING_PREFS, 1)).toBe(true);
    expect(readingSettingsAreDefault({ ...DEFAULT_READING_PREFS, font: "dyslexia" }, 1)).toBe(false);
    expect(readingSettingsAreDefault(DEFAULT_READING_PREFS, 1.25)).toBe(false);
  });

  it("is mounted in the toolbar's Više menu and sends nothing to the server", () => {
    const toolbar = readFileSync(resolve(process.cwd(), "src/host/editor/toolbar/ToolbarBehaviour.tsx"), "utf8");
    expect(toolbar).toContain("<ReadingSettingsDialog");
    expect(toolbar).toContain('id: "reading-settings"');
    const own = ["ReadingSettingsDialog.tsx", "rate-store.ts"].map((f) => readFileSync(resolve(process.cwd(), "src/host/editor/reading-settings", f), "utf8")).join("\n");
    expect(own).not.toMatch(/fetch\(|callMigrationRoute|\/api\/v1/);
  });
});


describe("panel density and typewriter (ED-OGL-7)", () => {
  beforeEach(() => forgetTypewriter());
  it("density goes on <html> and Zadano puts it back", () => {
    const store = mount();
    const select = [...host.querySelectorAll("select")].find((s) => [...s.options].some((o) => o.textContent === t.density.compact)) as HTMLSelectElement | undefined;
    expect(select).toBeDefined();
    act(() => { store.set("density", "compact"); });
    expect(document.documentElement.getAttribute("data-reading-density")).toBe("compact");
    expect(readingSettingsAreDefault(store.get(), 1)).toBe(false);
    act(() => { resetReadingSettings(store); });
    expect(document.documentElement.getAttribute("data-reading-density")).toBe("full");
  });
  it("the typewriter toggle is saved, counts as a change, and Zadano turns it off", () => {
    mount();
    expect(readingSettingsAreDefault(DEFAULT_READING_PREFS, 1, true)).toBe(false);
    act(() => { setTypewriter(true); });
    expect(localStorage.getItem(TYPEWRITER_KEY)).toBe("1");
    expect(getTypewriter()).toBe(true);
    act(() => { resetReadingSettings(createReadingStore(localStorage, document.documentElement)); });
    expect(getTypewriter()).toBe(false);
    expect(localStorage.getItem(TYPEWRITER_KEY)).toBe("0");
  });
});
