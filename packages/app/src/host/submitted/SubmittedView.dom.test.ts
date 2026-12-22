// @vitest-environment jsdom
// The frame's elements, ids and order are the prototype's (editor-nastavnik-predano/dist/predaja/index.html); its stylesheet depends on them.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import SubmittedView, { type SubmittedViewProps } from "./SubmittedView";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let narrow: boolean;
let widen: (() => void) | undefined;
const onMode = vi.fn();
const onTab = vi.fn();
const $ = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const button = (scope: string, label: string) => [...$(scope).querySelectorAll("button")].find((b) => b.textContent === label)!;
const click = (el: HTMLElement) => act(() => { el.focus(); el.click(); });

const render = (more: Partial<SubmittedViewProps> = {}) => act(() => root.render(h(SubmittedView, {
  mode: "read", onMode, onMenu: () => {}, mark: null, bar: "Verzija 3", receipt: h("section", { className: "fr-proof" }, "Predaja V3"),
  tabs: [{ id: "contents", label: "Sadržaj", icon: "ListTree" }, { id: "remarks", label: "Komentari", icon: "MessagesSquare", count: 2 }],
  tab: "contents", onTab, panel: "Popis poglavlja", railLabel: "Nastavnički pregled", railTitle: "Moj pregled", children: "Tekst rada", ...more,
})));

beforeEach(() => {
  narrow = false;
  widen = undefined;
  vi.stubGlobal("matchMedia", () => ({
    get matches() { return narrow; }, addEventListener: (_: string, run: () => void) => { widen = run; }, removeEventListener() {},
  }));
  document.body.innerHTML = "<div></div>";
  root = createRoot(document.body.firstElementChild!);
  render();
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("frame of a submitted work", () => {
  it("has the prototype's structure in its order", () => {
    expect([...document.querySelectorAll("[id]")].map((el) => el.tagName.toLowerCase() + "#" + el.id)).toEqual(
      ["div#folio", "header#mast", "div#spread", "main#reading", "div#bar", "div#flow", "article#material", "button#veil", "aside#rail", "nav#pocket"]);
    expect([...$("#rail").children].map((el) => el.className)).toEqual(["fr-phone fr-dhead", "fr-wide", "fr-side-tabs", "fr-sidebody"]);
    expect([...$("#mast").children].map((el) => el.className || el.tagName)).toEqual(["fr-brand", "NAV", "fr-actions"]);
    expect($("#material").className).toBe("fr-sheet");
  });

  it("marks the open reading and reports the chosen one", () => {
    expect($("#mast nav [aria-current=page]").textContent).toBe("Cijeli rad");
    click(button("#mast nav", "Usporedba"));
    expect(onMode).toHaveBeenCalledWith("diff");
  });

  it("changes the tab on a wide screen without a drawer", () => {
    click(button("#rail nav", "Komentari2"));
    expect(onTab).toHaveBeenCalledWith("remarks");
    expect($("#rail").className).toBe("");
    expect($("#reading").hasAttribute("inert")).toBe(false);
  });

  it("opens the drawer on a narrow screen, keeps the page behind it inert and returns the focus on Escape", () => {
    narrow = true;
    const opener = button("#pocket", "Komentari");
    click(opener);
    expect($("#rail").className).toBe("shown");
    expect($("#veil").hidden).toBe(false);
    for (const id of ["#mast", "#reading", "#pocket"]) expect($(id).hasAttribute("inert")).toBe(true);
    expect(document.activeElement).toBe($("[data-act=hideAside]"));
    act(() => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
    expect($("#rail").className).toBe("");
    expect($("#veil").hidden).toBe(true);
    expect($("#reading").hasAttribute("inert")).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it("shows the submission as its own panel in the drawer", () => {
    narrow = true;
    click(button("#pocket", "Predaja"));
    expect($("#rail .fr-dhead b").textContent).toBe("O predaji");
    expect($(".fr-sidebody").textContent).toBe("Predaja V3");
    expect(onTab).not.toHaveBeenCalled();
    click($("#veil"));
    expect($(".fr-sidebody").textContent).toBe("Popis poglavlja");
  });

  it("closes the drawer when the window becomes wide", () => {
    narrow = true;
    click(button("#pocket", "Sadržaj"));
    narrow = false;
    act(() => widen!());
    expect($("#rail").className).toBe("");
    expect($("#mast").hasAttribute("inert")).toBe(false);
  });

  it("puts the prototype's class for reading without distractions on the frame", () => {
    render({ full: true });
    expect($("[data-predani-rad]").className).toBe("fr-full");
  });
});
