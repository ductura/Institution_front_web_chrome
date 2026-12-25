// @vitest-environment jsdom
// ED-OGL-3 §2.1: the "Svi alati" dialog: filtering without diacritics, keyboard, recent commands and running one.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Command } from "@ductura/ui";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AllToolsDialog } from "./AllTools";
import { pushRecent, RECENT_KEY, toolSections } from "./all-tools-logic";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

const commands: Command[] = [
  { id: "bold", label: "Podebljano", group: "Oblikovanje" },
  { id: "italic", label: "Kurziv", group: "Oblikovanje", disabled: true, hint: "samo uz uređivanje" },
  { id: "history", label: "Povijest rada", group: "Rad" },
  { id: "find", label: "Traži", group: "Uz tekst" },
  { id: "source:1", label: "Čuvari šuma", group: "Izvori", searchOnly: true },
];

let root: Root | null = null;
let host: HTMLElement;
const onRun = vi.fn();
const onClose = vi.fn();

const render = () => act(() => root!.render(<AllToolsDialog open commands={commands} onRun={onRun} onClose={onClose} />));
const input = () => document.querySelector<HTMLInputElement>('input[role="combobox"]')!;
const options = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')];
const nameOf = (option: HTMLElement) => option.querySelector("b")!.textContent;
const type = (value: string) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input(), value);
  input().dispatchEvent(new Event("input", { bubbles: true }));
});
const press = (key: string) => act(() => { input().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); });

beforeEach(() => {
  localStorage.clear(); onRun.mockClear(); onClose.mockClear();
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
});
afterEach(() => { act(() => root?.unmount()); root = null; document.body.replaceChildren(); });

describe("Svi alati", () => {
  it("is a labelled dialog with a focused combobox over a listbox, groups in the sample's order", () => {
    render();
    const dialog = document.querySelector("dialog")!;
    expect(document.getElementById(dialog.getAttribute("aria-labelledby")!)?.textContent).toBe("Svi alati");
    expect(document.activeElement).toBe(input());
    expect(input().getAttribute("aria-controls")).toBe(document.querySelector('[role="listbox"]')!.id);
    expect([...document.querySelectorAll('[role="group"]')].map((g) => g.getAttribute("aria-label"))).toEqual(["Rad", "Oblikovanje", "Uz tekst"]);
    expect(options().map((o) => o.querySelector("b")!.textContent)).toEqual(["Povijest rada", "Podebljano", "Kurziv", "Pronađi"]);
    // NAR-2: under the name stands the shortcut, or why the tool is grey; the screen reader hears it as the description.
    const lines = options().map((option) => option.querySelector("small")?.textContent);
    expect(lines).toContain("Ctrl+B");
    expect(lines[2]).toBe("samo uz uređivanje");
    expect(document.getElementById(options()[2]!.getAttribute("aria-describedby")!)!.textContent).toBe("samo uz uređivanje");
    // Nothing is highlighted until a key or hover.
    expect(options().every((o) => o.getAttribute("aria-selected") === "false")).toBe(true);
    expect(input().getAttribute("aria-activedescendant")).toBeNull();
  });

  it("filters ignoring diacritics, lists chapters and sources for a query only, and says when nothing matches", () => {
    render();
    type("pronadi");
    expect(options().map(nameOf)).toEqual(["Pronađi"]);
    // The label the sample's name replaced is searched too, and not shown.
    type("trazi");
    expect(options().map(nameOf)).toEqual(["Pronađi"]);
    type("cuvari");
    expect(options().map(nameOf)).toEqual(["Čuvari šuma"]);
    type("zzz");
    expect(options()).toHaveLength(0);
    expect(document.body.textContent).toContain("Nema rezultata.");
  });

  it("finds a tool by Word's name without showing it, and Enter runs it", () => {
    render();
    type("find and replace");
    expect(options().map(nameOf)).toEqual(["Pronađi"]);
    expect(options()[0]!.getAttribute("aria-selected")).toBe("true");
    expect(input().getAttribute("aria-activedescendant")).toBe(options()[0]!.id);
    press("Enter");
    expect(onRun).toHaveBeenCalledWith("find");
  });

  it("moves with the arrow keys over runnable entries only and runs the active one on Enter", () => {
    render();
    press("ArrowDown");
    expect(options()[0]!.getAttribute("aria-selected")).toBe("true");
    press("ArrowDown");
    expect(options()[1]!.getAttribute("aria-selected")).toBe("true");
    press("ArrowDown");
    expect(options()[3]!.getAttribute("aria-selected")).toBe("true"); // skips the disabled "Kurziv"
    press("ArrowDown");
    expect(options()[0]!.getAttribute("aria-selected")).toBe("true"); // wraps
    press("ArrowUp");
    expect(options()[3]!.getAttribute("aria-selected")).toBe("true");
    press("Enter");
    expect(onClose).toHaveBeenCalledOnce();
    expect(onRun).toHaveBeenCalledWith("find");
  });

  it("runs the first entry on Enter without any highlight, as the sample does", () => {
    render();
    press("Enter");
    expect(onRun).toHaveBeenCalledWith("history");
  });

  it("does not run a disabled entry and closes on Escape", () => {
    render();
    act(() => options()[2]!.click());
    expect(onRun).not.toHaveBeenCalled();
    press("Escape");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("runs a clicked command, remembers it, and shows it first under Nedavno next time", () => {
    render();
    act(() => options()[3]!.click());
    expect(onRun).toHaveBeenCalledWith("find");
    expect(JSON.parse(localStorage.getItem(RECENT_KEY)!)).toEqual(["find"]);
    act(() => root!.render(<AllToolsDialog open={false} commands={commands} onRun={onRun} onClose={onClose} />));
    render();
    expect(document.querySelector('[role="group"]')!.getAttribute("aria-label")).toBe("Nedavno");
    expect(nameOf(options()[0]!)).toBe("Pronađi");
    expect(options().filter((o) => nameOf(o) === "Pronađi")).toHaveLength(1);
  });
});

describe("Svi alati: the sample's entry markup and phone sheet", () => {
  it("draws every entry as decorative icon, name and the hidden chevron, in the sample's svg form", () => {
    render();
    for (const option of options()) {
      const svgs = option.querySelectorAll("svg");
      expect(svgs).toHaveLength(2);
      for (const svg of svgs) {
        expect(svg.getAttribute("aria-hidden")).toBe("true");
        expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
        expect(svg.getAttribute("stroke-width")).toBe("1.75");
      }
      expect(svgs[0]!.getAttribute("width")).toBe("18");
      expect(svgs[1]!.getAttribute("width")).toBe("15");
      expect(svgs[0]!.innerHTML).not.toBe("");
      expect(option.querySelector("b")).not.toBeNull();
    }
    // Names are not polluted by the icons.
    expect(options()[0]!.querySelector("b")!.textContent).toBe("Povijest rada");
  });

  it("has no sheet marker on a wide screen and becomes the bottom sheet under the phone breakpoint", () => {
    render();
    expect(document.querySelector("[data-narrow]")).toBeNull();
    act(() => root!.unmount());
    const listeners: (() => void)[] = [];
    window.matchMedia = ((query: string) => ({
      matches: query === "(max-width: 760px)", media: query,
      addEventListener: (_: string, fn: () => void) => listeners.push(fn), removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    root = createRoot(host);
    render();
    const marker = document.querySelector("[data-narrow]");
    expect(marker).not.toBeNull();
    expect(marker!.className).toMatch(/sheet/);
    expect(document.querySelector("dialog")!.contains(marker)).toBe(true);
    // Roles stay: combobox over listbox, options.
    expect(input().getAttribute("role")).toBe("combobox");
    expect(document.querySelector('[role="listbox"]')).not.toBeNull();
    delete (window as { matchMedia?: unknown }).matchMedia;
  });
});

describe("toolSections", () => {
  it("puts unknown groups after the sample's and keeps the recent ones out of a typed query", () => {
    const sections = toolSections(commands, "", ["history"], "Nedavno");
    expect(sections.map((s) => s.title)).toEqual(["Nedavno", "Oblikovanje", "Uz tekst"]);
    expect(toolSections(commands, "povijest", ["history"], "Nedavno").map((s) => s.title)).toEqual(["Rad"]);
    expect(toolSections(commands, "sum", [], "Nedavno").map((s) => s.title)).toEqual(["Izvori"]);
  });
  it("keeps four recent ids, newest first", () => {
    expect(pushRecent(["a", "b", "c", "d"], "c")).toEqual(["c", "a", "b", "d"]);
    expect(pushRecent(["a", "b", "c", "d"], "e")).toEqual(["e", "a", "b", "c"]);
  });
});
