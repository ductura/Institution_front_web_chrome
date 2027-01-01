// ED-CIJELI: "Literatura" and the notes on the sheet (prototype #bib, #fnlist); every value is invented.
// @vitest-environment jsdom
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { citationStyleOf } from "../../citation-styles/catalog";
import { citationStyleText } from "../../citation-styles/messages.hr";
import { SheetBibliographyBox, SheetFootnotesBox, SheetLiterature, SheetLiteratureView } from "./SheetLiterature";
import { bibliographyStudentHr as t } from "./messages.hr";
import { defaultEffectiveStyle, effectiveStyle, sheetEntries, styledLiterature } from "./styled-entries";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getSchema } from "@tiptap/core";
import { createEditorExtensionsV3 } from "../../../../../../editor-core/src/editor/schema";

const book = (family: string, title: string, year = 2020) =>
  ({ id: `s-${title}`, type: "book", authors: [{ kind: "person", family, given: "Ana" }], year, title, place: "Zagreb", publisher: "Ogledna naklada" });
type Node = { type: string; attrs?: Record<string, unknown>; content?: Node[] };
const cite = (sourceId: string): Node => ({ type: "citation", attrs: { sourceId } });
const schema = getSchema(createEditorExtensionsV3());
const docOf = (sources: unknown[], ...inline: Node[]) => schema.nodeFromJSON({ type: "doc", attrs: { sources },
  content: [{ type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" }, content: inline }] }).toJSON();
const sources = [book("Babić", "Prvi"), book("Anić", "Drugi")];

// ED-POB-38: a footnote's citations sit in its attributes (document v4), so the JSON is written by hand.
const noted = (...inline: Node[]) => ({ type: "doc", attrs: { sources }, content: [{ type: "paragraph", content: inline }] });
const note = (sourceId: string): Node => ({ type: "footnote", attrs: { text: "Vidi ", content: [
  { type: "text", text: "Vidi ", marks: [] }, { type: "citation", sourceId }] } });

describe("SheetLiteratureView", () => {
  it("ED-POB-38: a source cited only in a footnote is listed, on the sheet and in a submitted work, without a position in the text", () => {
    const json = noted(note("s-Drugi"), cite("s-Prvi"));
    for (const readOnly of [false, true]) {
      const html = renderToStaticMarkup(h(SheetLiteratureView, { json, shown: defaultEffectiveStyle(), readOnly }));
      expect(html).toContain("Anić, Ana (2020) Drugi.");
      expect(html).not.toContain("data-uncited");
    }
    const out = styledLiterature(json, defaultEffectiveStyle().style);
    expect(out.citations.map((c) => [c.index, c.sourceId])).toEqual([[0, "s-Prvi"]]);
  });

  it("ED-POB-38: a numeric style numbers a footnote's source where the footnote stands", () => {
    const out = styledLiterature(noted(note("s-Drugi"), cite("s-Prvi")), citationStyleOf("ieee")!);
    expect(out.entries.map((e) => [e.number, e.sourceId])).toEqual([[1, "s-Drugi"], [2, "s-Prvi"]]);
    expect(out.citations.map((c) => [c.index, c.text])).toEqual([[0, "[2]"]]);
  });

  it("ED-POB-38: a submitted work prints the citation inside a plain footnote", () => {
    const html = renderToStaticMarkup(h(SheetLiteratureView, { json: noted(note("s-Drugi")), shown: defaultEffectiveStyle(), readOnly: true }));
    expect(html).toContain("Anić 2020");
    expect(html).toContain("Vidi ");
  });

  it("lists the cited sources under a Literatura heading, with the style note", () => {
    const html = renderToStaticMarkup(h(SheetLiteratureView, { json: docOf(sources, cite("s-Prvi"), cite("s-Drugi")), shown: defaultEffectiveStyle() }));
    expect(html).toContain('id="bib"');
    expect(html).toContain("<h2>Literatura</h2>");
    expect(html.indexOf("Anić, Ana (2020) Drugi.")).toBeLessThan(html.indexOf("Babić, Ana (2020) Prvi."));
    expect(html).toContain("stil: FPZG.");
    expect(html).not.toContain("Brojevi idu redom");
    expect(html).not.toContain('id="fnlist"');
  });

  it("ED-POB-106: a source not cited yet stands in its place, marked; a submitted work leaves it out", () => {
    const three = [...sources, book("Barić", "Treći")];
    const json = docOf(three, cite("s-Prvi"), cite("s-Treći"));
    const html = renderToStaticMarkup(h(SheetLiteratureView, { json, shown: defaultEffectiveStyle() }));
    expect([...html.matchAll(/>([^<]*?) \(20\d\d\)/gu)].map((m) => m[1])).toEqual(["Anić, Ana", "Babić, Ana", "Barić, Ana"]);
    expect(html.match(/data-uncited/gu)).toHaveLength(1);
    expect(html).toContain(`Drugi. Zagreb: Ogledna naklada.<small> (${t.sheetUncited})</small>`);
    expect(renderToStaticMarkup(h(SheetLiteratureView, { json, shown: defaultEffectiveStyle(), readOnly: true }))).not.toContain("Drugi");
  });

  it("ED-POB-106: a source not cited yet takes no number and no year letter", () => {
    const twins = [book("Anić", "A"), book("Anić", "B"), book("Anić", "C")];
    const json = docOf(twins, cite("s-A"), cite("s-C"));
    const own = styledLiterature(json, defaultEffectiveStyle().style);
    const all = sheetEntries(json, defaultEffectiveStyle().style, own);
    expect(all.filter((entry) => !entry.uncited)).toEqual(own.entries);
    expect(all.map((entry) => entry.sourceId)).toEqual(["s-A", "s-B", "s-C"]);
    expect(all[1]?.text).toContain("(2020)");
    const ieee = citationStyleOf("ieee")!;
    const numbered = sheetEntries(json, ieee, styledLiterature(json, ieee));
    expect(numbered.map((entry) => entry.number)).toEqual([1, 2, undefined]);
  });

  it("says the list builds itself when the work has no source yet", () => {
    const html = renderToStaticMarkup(h(SheetLiteratureView, { json: docOf([]), shown: defaultEffectiveStyle() }));
    expect(html).toContain(t.sheetEmpty);
  });

  it("numeric styles say how the numbers go", () => {
    const shown = effectiveStyle({ kind: "style", id: "ieee", style: citationStyleOf("ieee")! });
    const html = renderToStaticMarkup(h(SheetLiteratureView, { json: docOf(sources, cite("s-Prvi")), shown }));
    expect(html).toContain("[1] A. Babić, Prvi. Zagreb: Ogledna naklada, 2020.");
    expect(html).toContain("Brojevi idu redom kojim se izvori prvi put spominju.");
  });

  it("never names FPZG as the style when the institution's style is unknown, unread or still loading", () => {
    const reads = [
      [{ kind: "fallback", id: "fpzg", style: citationStyleOf("fpzg")! }, citationStyleText.unavailableStyle],
      [{ kind: "error" }, citationStyleText.readFailed],
      [{ kind: "loading" }, citationStyleText.loading],
    ] as const;
    for (const [read, why] of reads) {
      const html = renderToStaticMarkup(h(SheetLiteratureView, { json: docOf(sources, cite("s-Prvi")), shown: effectiveStyle(read) }));
      expect(html, read.kind).toContain(why);
      expect(html, read.kind).not.toContain("stil: FPZG");
    }
  });

  it("an institution with APA gets APA entries under its own name", () => {
    const shown = effectiveStyle({ kind: "style", id: "apa", style: citationStyleOf("apa")! });
    const html = renderToStaticMarkup(h(SheetLiteratureView, { json: docOf(sources, cite("s-Prvi")), shown }));
    expect(html).toContain("stil: APA.");
    expect(html).toContain("Babić");
    expect(html).not.toContain("FPZG");
  });

  it("the footnote system adds the numbered notes above Literatura", () => {
    const shown = effectiveStyle({ kind: "footnote", style: citationStyleOf("fpzg")! });
    const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const json = docOf([{ ...book("Babić", "Prvi"), id }], cite(id), { type: "footnote", attrs: { text: "Ogledna bilješka" } });
    const html = renderToStaticMarkup(h(SheetLiteratureView, { json, shown }));
    expect(html).toContain('id="fnlist"');
    expect(html).toContain("<sup>1</sup>");
    expect(html).toContain("<sup>2</sup> Ogledna bilješka");
    expect(html).toContain(`stil: ${citationStyleText.footnoteName}.`);
    expect(html.indexOf('id="fnlist"')).toBeLessThan(html.indexOf('id="bib"'));
  });
});

describe("notes outside the footnote system", () => {
  it("stand on the sheet in every style, without the citations", () => {
    const json = docOf(sources, cite("s-Prvi"), { type: "footnote", attrs: { text: "Ogledna bilješka" } });
    for (const id of ["apa", "ieee", "fpzg"] as const) {
      const shown = effectiveStyle({ kind: "style", id, style: citationStyleOf(id)! });
      for (const readOnly of [false, true]) {
        const html = renderToStaticMarkup(h(SheetLiteratureView, { json, shown, readOnly }));
        expect(html, id).toContain("<sup>1</sup> Ogledna bilješka");
        expect(html, id).not.toContain("<sup>2</sup>");
      }
    }
  });
});

describe("boxes", () => {
  it("the notes box is absent when there are no notes or the list is unavailable", () => {
    expect(renderToStaticMarkup(h(SheetFootnotesBox, { list: { kind: "notes", notes: [] } }))).toBe("");
    expect(renderToStaticMarkup(h(SheetFootnotesBox, { list: { kind: "unavailable" } }))).toBe("");
  });
  it("a Literatura entry hangs: the entry class carries the negative text indent", () => {
    const html = renderToStaticMarkup(h(SheetBibliographyBox, { entries: [{ sourceId: "x", text: "Ogledni zapis." }], styleName: "FPZG" }));
    expect(html).toContain("Ogledni zapis.");
    const css = readFileSync(join(process.cwd(), "src/host/editor/bibliography/student/SheetLiterature.module.css"), "utf8");
    expect(css).toMatch(/\.entry \{[^}]*padding-left: 1\.6em;[^}]*text-indent: -1\.6em;/);
    expect(css).toMatch(/\.fnl \{[^}]*border-top: 1px solid var\(--rule\);/);
  });
  it("without an editor nothing is drawn", () => {
    expect(renderToStaticMarkup(h(SheetLiterature, { editor: null }))).toBe("");
  });
});

describe("return to the note in the work", () => {
  it("counts repeated citations and notes inside boxes in one sequence", async () => {
    const { returnToNote } = await import("./note-return");
    const root = document.createElement("article");
    root.innerHTML = '<span data-citation></span><aside><span data-footnote tabindex="0"></span></aside><span data-citation></span>';
    document.body.append(root);
    try {
      const marks = Array.from(root.querySelectorAll("span"));
      for (const mark of marks) mark.scrollIntoView = () => {};
      expect(returnToNote(root, 3, 3)).toBe(true);
      expect(document.activeElement).toBe(marks[2]);
      expect(returnToNote(root, 2, 3)).toBe(true);
      expect(document.activeElement).toBe(marks[1]);
      expect(marks[2]!.hasAttribute("tabindex")).toBe(false);
      expect(marks[1]!.tabIndex).toBe(0);
      expect(returnToNote(root, 1, 2)).toBe(false);
      expect(returnToNote(root, 4, 3)).toBe(false);
      expect(document.activeElement).toBe(marks[1]);
    } finally { root.remove(); }
  });

  it("follows a focused note across rotation until the reader navigates away", async () => {
    const { returnToNote } = await import("./note-return");
    const root = document.createElement("article");
    root.innerHTML = '<span data-footnote tabindex="0"></span>';
    document.body.append(root);
    const mark = root.querySelector("span")!;
    const show = vi.fn();
    mark.scrollIntoView = show;
    let notify = () => {};
    const disconnect = vi.fn();
    vi.stubGlobal("ResizeObserver", class {
      constructor(fn: () => void) { notify = fn; }
      observe() {}
      disconnect = disconnect;
    });
    try {
      expect(returnToNote(root, 1, 1)).toBe(true);
      notify();
      expect(show).toHaveBeenCalledTimes(1);
      vi.stubGlobal("innerWidth", window.innerWidth + 100);
      notify();
      expect(show).toHaveBeenCalledTimes(2);
      document.dispatchEvent(new Event("pointerdown"));
      expect(disconnect).toHaveBeenCalledOnce();
    } finally { root.remove(); vi.unstubAllGlobals(); }
  });

  it("follows a sheet that reflows after the window already has its new width, until the reader scrolls", async () => {
    const { returnToNote } = await import("./note-return");
    const root = document.createElement("article");
    root.innerHTML = '<span data-footnote tabindex="0"></span>';
    document.body.append(root);
    const mark = root.querySelector("span")!;
    const show = vi.fn();
    mark.scrollIntoView = show;
    let height = 800;
    Object.defineProperty(root, "offsetHeight", { get: () => height });
    let notify = () => {};
    const observed: Element[] = [];
    vi.stubGlobal("ResizeObserver", class {
      constructor(fn: () => void) { notify = fn; }
      observe(el: Element) { observed.push(el); }
      disconnect() { notify = () => {}; }
    });
    try {
      expect(returnToNote(root, 1, 1)).toBe(true);
      expect(observed).toContain(root);
      notify();
      expect(show).toHaveBeenCalledTimes(1);
      height = 1600;
      notify();
      expect(show).toHaveBeenCalledTimes(2);
      document.dispatchEvent(new Event("wheel"));
      height = 2400;
      notify();
      expect(show).toHaveBeenCalledTimes(2);
    } finally { root.remove(); vi.unstubAllGlobals(); }
  });

  it("replaces a repeated jump and releases the active resize watcher at teardown", async () => {
    const { returnToNote, stopReturningToNote } = await import("./note-return");
    const root = document.createElement("article");
    root.innerHTML = '<span data-footnote tabindex="0"></span>';
    document.body.append(root);
    root.querySelector("span")!.scrollIntoView = () => {};
    const disconnect = vi.fn();
    vi.stubGlobal("ResizeObserver", class {
      observe() {}
      disconnect = disconnect;
    });
    try {
      expect(returnToNote(root, 1, 1)).toBe(true);
      expect(returnToNote(root, 1, 1)).toBe(true);
      expect(disconnect).toHaveBeenCalledOnce();
      root.remove();
      stopReturningToNote(root);
      expect(disconnect).toHaveBeenCalledTimes(2);
      document.dispatchEvent(new Event("pointerdown"));
      expect(disconnect).toHaveBeenCalledTimes(2);
    } finally {
      stopReturningToNote(root);
      root.remove();
      vi.unstubAllGlobals();
    }
  });

  it("keeps the submitted sheet static even when a jump handler exists", () => {
    const shown = effectiveStyle({ kind: "footnote", style: citationStyleOf("fpzg")! });
    const json = docOf([], { type: "footnote", attrs: { text: "Bilješka" } });
    const props = { json, shown, jump: () => true };
    expect(renderToStaticMarkup(h(SheetLiteratureView, props))).toContain(t.returnNote(1));
    expect(renderToStaticMarkup(h(SheetLiteratureView, { ...props, readOnly: true }))).not.toContain("<button");
  });
});
