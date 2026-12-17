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
    expect([...document.querySelectorAll('[role="group"]')].map((g) => g.getAttribute("aria-label"))).toEqual(["Rad", "Uz tekst", "Oblikovanje"]);
    expect(options().map((o) => o.textContent)).toEqual(["Povijest rada", "Traži", "Podebljano", "Kurzivsamo uz uređivanje"]);
    expect(input().getAttribute("aria-activedescendant")).toBe(options()[0]!.id);
  });

  it("filters ignoring diacritics, lists chapters and sources for a query only, and says when nothing matches", () => {
    render();
    type("trazi");
    expect(options().map((o) => o.textContent)).toEqual(["Traži"]);
    type("cuvari");
    expect(options().map((o) => o.textContent)).toEqual(["Čuvari šuma"]);
    type("zzz");
    expect(options()).toHaveLength(0);
    expect(document.body.textContent).toContain("Nema rezultata.");
  });

  it("moves with the arrow keys over runnable entries only and runs the active one on Enter", () => {
    render();
    press("ArrowDown");
    expect(options()[1]!.getAttribute("aria-selected")).toBe("true");
    press("ArrowDown");
    expect(options()[2]!.getAttribute("aria-selected")).toBe("true");
    press("ArrowDown");
    expect(options()[0]!.getAttribute("aria-selected")).toBe("true"); // wraps over the disabled "Kurziv"
    press("ArrowUp");
    expect(options()[2]!.getAttribute("aria-selected")).toBe("true");
    press("Enter");
    expect(onClose).toHaveBeenCalledOnce();
    expect(onRun).toHaveBeenCalledWith("bold");
  });

  it("does not run a disabled entry and closes on Escape", () => {
    render();
    act(() => options()[3]!.click());
    expect(onRun).not.toHaveBeenCalled();
    press("Escape");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("runs a clicked command, remembers it, and shows it first under Nedavno next time", () => {
    render();
    act(() => options()[1]!.click());
    expect(onRun).toHaveBeenCalledWith("find");
    expect(JSON.parse(localStorage.getItem(RECENT_KEY)!)).toEqual(["find"]);
    act(() => root!.render(<AllToolsDialog open={false} commands={commands} onRun={onRun} onClose={onClose} />));
    render();
    expect(document.querySelector('[role="group"]')!.getAttribute("aria-label")).toBe("Nedavno");
    expect(options()[0]!.textContent).toBe("Traži");
    expect(options().filter((o) => o.textContent === "Traži")).toHaveLength(1);
  });
});

describe("toolSections", () => {
  it("puts unknown groups after the sample's and keeps the recent ones out of a typed query", () => {
    const sections = toolSections(commands, "", ["history"], "Nedavno");
    expect(sections.map((s) => s.title)).toEqual(["Nedavno", "Uz tekst", "Oblikovanje"]);
    expect(toolSections(commands, "povijest", ["history"], "Nedavno").map((s) => s.title)).toEqual(["Rad"]);
    expect(toolSections(commands, "sum", [], "Nedavno").map((s) => s.title)).toEqual(["Izvori"]);
  });
  it("keeps four recent ids, newest first", () => {
    expect(pushRecent(["a", "b", "c", "d"], "c")).toEqual(["c", "a", "b", "d"]);
    expect(pushRecent(["a", "b", "c", "d"], "e")).toEqual(["e", "a", "b", "c"]);
  });
});
