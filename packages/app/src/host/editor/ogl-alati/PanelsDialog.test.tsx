// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

import { PanelsDialog, sideRows } from "./PanelsDialog";
import { PANEL_CATALOG } from "./panel-ids";
import { PANELS_KEY, loadPanels } from "./panel-layouts";
import { oglAlatiHr } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const t = oglAlatiHr.panels;

beforeEach(() => {
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
});
afterEach(() => { document.body.innerHTML = ""; localStorage.clear(); });

const mount = (onClose = () => undefined) => {
  const host = document.body.appendChild(document.createElement("div"));
  act(() => { createRoot(host).render(createElement(PanelsDialog, { open: true, onClose })); });
};
const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === label || b.getAttribute("aria-label") === label) as HTMLButtonElement;

describe("panel ids", () => {
  it("are the real right groups and left parts, with Rad among them", () => {
    expect(PANEL_CATALOG.right).toContain("work");
    expect(PANEL_CATALOG.left).toContain("thread");
  });
  it("lists the panels that are on first, then the others", () => {
    expect(sideRows(["b"], ["a", "b", "c"])).toEqual([{ id: "b", on: true }, { id: "a", on: false }, { id: "c", on: false }]);
  });
});

describe("Prilagodi panele", () => {
  it("keeps Rad on, turns others on and saves the layout", () => {
    mount();
    const boxes = [...document.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    const rad = boxes.find((b) => b.closest("[data-key]")?.textContent?.includes(t.rightNames.work));
    expect(rad?.checked).toBe(true);
    expect(rad?.disabled).toBe(true);
    // Napredak and Bilješke are on by default (panel-layouts DEFAULTS); Rokovi is off.
    const progress = boxes.find((b) => b.closest("[data-key]")?.textContent?.includes(t.leftNames.deadlines));
    expect(progress?.checked).toBe(false);
    act(() => { progress?.click(); });
    act(() => { button(t.save).click(); });
    expect(loadPanels(PANEL_CATALOG).desktop.slots[0].left).toContain("deadlines");
    expect(localStorage.getItem(PANELS_KEY)).not.toBeNull();
  });
  it("moves a panel in the chosen layout and restores the presets", () => {
    mount();
    const selects = [...document.querySelectorAll("select")] as HTMLSelectElement[];
    act(() => { selects[1]!.value = "2"; selects[1]!.dispatchEvent(new Event("change", { bubbles: true })); });
    act(() => { button(t.up(t.rightNames.comments)).click(); });
    act(() => { button(t.save).click(); });
    expect(loadPanels(PANEL_CATALOG).desktop.slots[2].right.slice(0, 2)).toEqual(["comments", "sources"]);
    mount();
    const again = [...document.querySelectorAll("select")] as HTMLSelectElement[];
    act(() => { again[1]!.value = "2"; again[1]!.dispatchEvent(new Event("change", { bubbles: true })); });
    act(() => { button(t.reset).click(); });
    act(() => { button(t.save).click(); });
    expect(loadPanels(PANEL_CATALOG).desktop.slots[2].right).toEqual([...PANEL_CATALOG.right]);
  });
});