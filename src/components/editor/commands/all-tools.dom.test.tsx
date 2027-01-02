// @vitest-environment jsdom
// SVI-ALATI: the "Svi alati" window: tabs, search without diacritics, keyboard, last used tools, the small sheet and the phone.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Command } from "@ductura/ui";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { Editor } from "@tiptap/core";
import { createEditorExtensionsV4 } from "@/editor";
import { V4_CORE_EXTENSIONS } from "@/editor/extensions-v4";
import { useCarryLook } from "../../../../packages/app/src/host/editor/toolbar/use-carry-look";
import { AllToolsDialog } from "./AllTools";
import { pushRecent, RECENT_KEY, toolSections } from "./all-tools-logic";
import { paperFont, toolRule } from "./tool-rules";

import { preloadLazyParts } from "../../../../packages/app/src/host/lazy-part";

// The windows below are loaded apart from the editor; here they are drawn at once.
beforeAll(preloadLazyParts);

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

const groups = () => [...document.querySelectorAll('[role="group"]')].map((g) => g.getAttribute("aria-label"));
const chosen = () => options().filter((o) => o.getAttribute("aria-selected") === "true").map(nameOf);
const aside = () => document.querySelector("aside");
const runButton = () => document.querySelector<HTMLButtonElement>("[data-pick-run]")!;

describe("Svi alati", () => {
  it("is a named dialog with a focused combobox over a listbox, the tools under the headings of the tabs", () => {
    render();
    const dialog = document.querySelector("dialog")!;
    expect(document.getElementById(dialog.getAttribute("aria-labelledby")!)?.textContent).toBe("Svi alati");
    expect(document.activeElement).toBe(input());
    expect(input().getAttribute("aria-controls")).toBe(document.querySelector('[role="listbox"]')!.id);
    expect(groups()).toEqual(["Oblikuj", "Provjeri", "Verzije rada"]);
    expect(options().map(nameOf)).toEqual(["Podebljano", "Kurziv", "Pronađi", "Povijest rada"]);
    expect(options()[0]!.querySelector("kbd")!.textContent).toBe("Ctrl+B");
    expect(document.getElementById(options()[1]!.getAttribute("aria-describedby")!)!.textContent).toBe("Samo uz uređivanje");
    // Enter runs what stands beside the list from the start.
    expect(chosen()).toEqual(["Podebljano"]);
    expect(input().getAttribute("aria-activedescendant")).toBe(options()[0]!.id);
    expect(aside()!.textContent).toContain("Podebljava označene riječi");
    expect(aside()!.querySelector("strong")!.textContent).toBe("češće prenose izjave");
  });

  it("says under a best match which heading the tool stands under (ED-POB-104)", () => {
    render();
    type("povijest");
    expect(options()[0]!.querySelector("small")!.textContent).toBe("U skupini Verzije rada");
    type("");
    expect(options()[0]!.querySelector("small")).toBeNull();
  });

  it("opens a tab by click and by arrow, and shows only its tools", () => {
    render();
    const tab = (name: string) => [...document.querySelectorAll<HTMLElement>('[role="tab"]')].find((one) => one.textContent === name)!;
    act(() => tab("Provjeri").click());
    expect(options().map(nameOf)).toEqual(["Pronađi"]);
    act(() => { tab("Provjeri").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); });
    expect(tab("Izvezi").getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(tab("Izvezi"));
    expect(options().map(nameOf)).toEqual(["Povijest rada"]);
    // A tool without a drawing has its sentence and no empty sheet.
    expect(aside()!.querySelector("[aria-hidden] > div")).toBeNull();
    expect(aside()!.textContent).toContain("Ranije verzije rada");
  });

  it("searches everything without accents, marks the letters, and lists chapters and sources for a query only", () => {
    render();
    type("pronadi");
    expect(document.querySelector('[role="tablist"]')).toBeNull();
    expect(groups()).toEqual(["Najbolje se podudara"]);
    expect(options().map(nameOf)).toEqual(["Pronađi"]);
    expect(options()[0]!.querySelector("mark")!.textContent).toBe("Pronađi");
    // The label the sample's name replaced is searched too, and not shown.
    type("trazi");
    expect(options().map(nameOf)).toEqual(["Pronađi"]);
    type("cuvari");
    expect(options().map(nameOf)).toEqual(["Čuvari šuma"]);
    expect(options()[0]!.querySelector("mark")!.textContent).toBe("Čuvari");
    type("zzz");
    expect(options()).toHaveLength(0);
    expect(document.querySelector('[role="status"]')!.textContent).toBe("Nema takvog alata. Pokušajte drugom riječi.");
  });

  it("finds a tool by Word's name without showing it, and Enter runs it", () => {
    render();
    type("find and replace");
    expect(options().map(nameOf)).toEqual(["Pronađi"]);
    press("Enter");
    expect(onClose).toHaveBeenCalledOnce();
    expect(onRun).toHaveBeenCalledWith("find");
  });

  it("reaches a grey tool with the arrows, says what it waits for, and never runs it", () => {
    render();
    press("ArrowDown");
    expect(chosen()).toEqual(["Kurziv"]);
    expect(runButton().disabled).toBe(true);
    expect(document.getElementById(runButton().getAttribute("aria-describedby")!)!.textContent).toBe("Samo uz uređivanje");
    press("Enter");
    act(() => options()[1]!.click());
    expect(onRun).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    press("ArrowUp");
    press("ArrowUp");
    expect(chosen()).toEqual(["Povijest rada"]); // wraps
    press("Enter");
    expect(onRun).toHaveBeenCalledWith("history");
  });

  it("closes on Escape", () => {
    render();
    press("Escape");
    expect(onClose).toHaveBeenCalledOnce();
    expect(onRun).not.toHaveBeenCalled();
  });

  it("runs a clicked tool, remembers it on this device, and shows it first next time, once", () => {
    render();
    act(() => options()[2]!.click());
    expect(onRun).toHaveBeenCalledWith("find");
    expect(JSON.parse(localStorage.getItem(RECENT_KEY)!)).toEqual(["find"]);
    act(() => root!.render(<AllToolsDialog open={false} commands={commands} onRun={onRun} onClose={onClose} />));
    render();
    expect(groups()[0]).toBe("Zadnje korišteno");
    expect(nameOf(options()[0]!)).toBe("Pronađi");
    expect(options().filter((o) => nameOf(o) === "Pronađi")).toHaveLength(1);
  });

  it("opens a second step on a phone, with a way back, and runs only from its button", () => {
    window.matchMedia = ((query: string) => ({ matches: query === "(max-width: 760px)", media: query, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia;
    try {
      render();
      // The field would bring up the keyboard over the tools.
      expect(document.activeElement).not.toBe(input());
      expect(aside()).toBeNull();
      act(() => options()[0]!.click());
      expect(onRun).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(runButton());
      expect(runButton().textContent).toBe("Podebljaj");
      const back = [...document.querySelectorAll("button")].find((one) => one.textContent!.includes("Svi alati"))!;
      act(() => back.click());
      expect(aside()).toBeNull();
      expect(options()).toHaveLength(4);
      act(() => options()[0]!.click());
      act(() => runButton().click());
      expect(onRun).toHaveBeenCalledWith("bold");
    } finally { delete (window as { matchMedia?: unknown }).matchMedia; }
  });
});

describe("the faculty's rule beside a tool", () => {
  const rule = (check: string, value: unknown, status: "verified" | "unverified" = "verified") => ({ ruleId: `ogledni--${check}`, label: check, category: "layout", value, status });
  const faculty = (...rules: ReturnType<typeof rule>[]) => ({ profileId: "ogledni", packageVersion: "1.0.0", citationStyle: null, rules });

  it("is one sentence from a confirmed rule", () => {
    const captions = faculty(rule("element-caption-rules", { captionPosition: { table: "above", figure: "below" }, sourceRequired: true }));
    expect(toolRule("table", captions)).toBe("Vaš fakultet traži naslov iznad tablice i naveden izvor.");
    expect(toolRule("image", captions)).toBe("Vaš fakultet traži naslov ispod slike i naveden izvor.");
    expect(toolRule("footnote", faculty(rule("footnote-size", 10)))).toBe("Vaš fakultet traži bilješke u veličini 10 pt.");
    expect(toolRule("chapter", faculty(rule("heading-rules", { levels: { 1: { size: 14, bold: true } } })))).toBe("Vaš fakultet traži za ovaj naslov veličinu 14 pt i podebljana slova.");
  });
  it("is silent without a rule, with a recommendation, and where two rules disagree", () => {
    expect(toolRule("footnote", null)).toBeUndefined();
    expect(toolRule("footnote", faculty())).toBeUndefined();
    expect(toolRule("footnote", faculty(rule("footnote-size", 10, "unverified")))).toBeUndefined();
    expect(toolRule("footnote", faculty(rule("footnote-size", 10), rule("footnote-size-2", 9)))).toBeUndefined();
    expect(toolRule("bold", faculty(rule("footnote-size", 10)))).toBeUndefined();
  });
});

describe("toolSections", () => {
  const titles = (query: string, recent: string[] = []) => toolSections(commands, { query, recent, recentTitle: "Zadnje", bestTitle: "Najbolje" }).map((section) => section.title);
  it("puts the last used first and keeps them out of a typed query, chapters and sources last", () => {
    expect(titles("", ["history"])).toEqual(["Zadnje", "Oblikuj", "Provjeri"]);
    expect(titles("povijest", ["history"])).toEqual(["Najbolje"]);
    expect(titles("sum")).toEqual(["Izvori"]);
  });
  it("keeps four recent ids, newest first", () => {
    expect(pushRecent(["a", "b", "c", "d"], "c")).toEqual(["c", "a", "b", "d"]);
    expect(pushRecent(["a", "b", "c", "d"], "e")).toEqual(["e", "a", "b", "c"]);
  });
});

describe("the type of the small sheet", () => {
  const rules = (value: unknown) => ({ rules: [{ ruleId: "izmisljeni--font", label: "font", category: "layout", value, status: "verified" }] }) as unknown as Parameters<typeof paperFont>[1];
  const editorIn = (html: string) => {
    const box = document.createElement("div");
    box.innerHTML = html;
    document.body.append(box);
    return { isDestroyed: false, view: { dom: box.querySelector(".text") } } as unknown as Parameters<typeof paperFont>[0];
  };
  const text = '<div class="text"><p style="font-family: Georgia">Tekst</p></div>';

  it("is the pages' own, and the faculty's where the text is reflowed in the reading type", () => {
    expect(paperFont(editorIn(`<div data-paged="">${text}</div>`), rules("Arial"))).toBe("Georgia");
    expect(paperFont(editorIn(`<div>${text}</div>`), rules("Arial"))).toMatch(/^"Arial", /u);
    expect(paperFont(editorIn(`<div>${text}</div>`), rules(["Arial", "Calibri"]))).toBeUndefined();
    expect(paperFont(editorIn(`<div>${text}</div>`), null)).toBeUndefined();
  });
});

describe("ED-POB-100: student format painter in Svi alati", () => {
  const say = vi.fn();
  const tools = [{ id: "bar:look", label: "Prenesi oblikovanje", group: "Oblikovanje" }];
  const work = () => new Editor({ extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS, content: "<p><strong>Uzorak</strong> riječ</p>" });
  let editor: Editor;
  function Student({ work }: { work: Editor }) {
    useCarryLook(work, true, say);
    return <AllToolsDialog open editor={work} commands={tools} onRun={onRun} onClose={onClose} />;
  }
  const click = (detail = 1, pointerType = "mouse") => act(() => {
    const event = new MouseEvent("click", { bubbles: true, detail });
    Object.defineProperty(event, "pointerType", { value: pointerType });
    options()[0]!.dispatchEvent(event);
  });
  const settle = () => act(() => { vi.advanceTimersByTime(500); });

  beforeEach(() => {
    vi.useFakeTimers();
    say.mockClear();
    editor = work();
    vi.advanceTimersByTime(1); // Let the editor finish assigning block identities before opening the palette.
    act(() => root!.render(<Student work={editor} />));
  });
  afterEach(() => {
    act(() => root!.render(null));
    editor.destroy();
    vi.useRealTimers();
  });

  it("runs a single mouse click once and records one recent tool", () => {
    click();
    expect(onClose).not.toHaveBeenCalled();
    settle();
    expect(onClose).toHaveBeenCalledOnce();
    expect(onRun).not.toHaveBeenCalled();
    expect(say).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("Kliknite riječ"));
    expect(JSON.parse(localStorage.getItem(RECENT_KEY)!)).toEqual(["bar:look"]);
  });

  it("keeps the format on the second click without running the single click later", () => {
    click();
    click(2);
    expect(onClose).toHaveBeenCalledOnce();
    settle();
    expect(onRun).not.toHaveBeenCalled();
    expect(say).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("Završite tipkom Esc."));
  });

  it("cancels the pending click on Escape", () => {
    click();
    press("Escape");
    settle();
    expect(onClose).toHaveBeenCalledOnce();
    expect(say).not.toHaveBeenCalled();
    expect(onRun).not.toHaveBeenCalled();
  });

  it("leaves a palette without a registered student toolbar alone", () => {
    act(() => root!.render(<AllToolsDialog open editor={editor} commands={tools} onRun={onRun} onClose={onClose} />));
    click();
    expect(onRun).toHaveBeenCalledExactlyOnceWith("bar:look");
    settle();
    expect(onClose).toHaveBeenCalledOnce();
    expect(say).not.toHaveBeenCalled();
  });

  it("does not paint a changed selection", () => {
    click();
    act(() => { editor.commands.setTextSelection(4); });
    settle();
    expect(onClose).not.toHaveBeenCalled();
    expect(say).not.toHaveBeenCalled();
    expect(onRun).not.toHaveBeenCalled();
  });

  it("cancels the pending click on a change of work", () => {
    click();
    const next = work();
    try {
      act(() => root!.render(<Student work={next} />));
      settle();
      expect(onClose).not.toHaveBeenCalled();
      expect(say).not.toHaveBeenCalled();
      expect(onRun).not.toHaveBeenCalled();
    } finally { next.destroy(); }
  });

  it.each(["touch", "Enter"])("keeps %s immediate and cancels a prior pending click", (action) => {
    click();
    if (action === "touch") click(1, "touch");
    else press("Enter");
    expect(onRun).toHaveBeenCalledExactlyOnceWith("bar:look");
    settle();
    expect(onClose).toHaveBeenCalledOnce();
    expect(say).not.toHaveBeenCalled();
  });
});
