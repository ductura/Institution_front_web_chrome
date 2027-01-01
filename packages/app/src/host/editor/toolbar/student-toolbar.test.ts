// @vitest-environment jsdom
// PIL-K-TRAKA: the host toolbar in the student's tools slot works over the same editor as the copied toolbar did:
// each of its tools gives the very document the copied toolbar's tool gave, labels and shortcuts stay, and the
// V2 schema's missing numbered list is not offered.
import { Editor } from "@tiptap/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";

import { createEditorExtensionsV3, createEditorExtensionsV4, NODE_ID_ATTRIBUTE } from "../../../../../editor-core/src/editor/schema";
import { BLOCK_STYLES, stateOf, TOOLS } from "../../../../../../src/components/editor/EditorToolbarFor.tsx";
import { EditorToolbarHost } from "./EditorToolbarHost";
import {
  copyToastText, evidenceMenuItem, exportMenuItems, hasNumberedList, inNumberedList, KEPT_LABELS, KEPT_TOOLBAR_LABEL, omittedTools, PENDING_INSERTS,
  toolbarCommands, toolbarStateOf, withPendingInserts,
} from "./StudentToolbar";
import { toolbarGroups } from "./toolbar-model";

const ID = "00000000-0000-4000-8000-000000000001";
const made: Editor[] = [];
function editorWith(): Editor {
  const element = document.createElement("div");
  document.body.append(element);
  const e = new Editor({
    element, extensions: createEditorExtensionsV3(),
    content: { type: "doc", content: [{ type: "paragraph", attrs: { [NODE_ID_ATTRIBUTE]: ID }, content: [{ type: "text", text: "Ogledni odlomak." }] }] },
  });
  e.commands.setTextSelection({ from: 1, to: 9 });
  made.push(e);
  return e;
}
afterEach(() => { while (made.length) made.pop()!.destroy(); });

const KEYS = ["bold", "italic", "bulletItem", "quote"] as const;
const COMMAND = { bold: "toggleBold", italic: "toggleItalic", bulletItem: "toggleBulletList", quote: "toggleQuote" } as const;

describe("student toolbar over the editor", () => {
  it.each(KEYS)("%s gives the document the copied toolbar's tool gave", (key) => {
    const [a, b] = [editorWith(), editorWith()];
    toolbarCommands(a)[COMMAND[key]]();
    TOOLS.find((t) => t.key === key)!.run(b);
    expect(a.getJSON()).toEqual(b.getJSON());
    expect(toolbarStateOf(stateOf(a))).toEqual(toolbarStateOf(stateOf(b)));
  });

  it("undo and redo run only when the editor can", () => {
    const e = editorWith();
    const run = toolbarCommands(e);
    const before = JSON.stringify(e.getJSON());
    run.undo();
    expect(JSON.stringify(e.getJSON())).toBe(before);
    run.toggleBold();
    expect(toolbarStateOf(stateOf(e)).canUndo).toBe(true);
    run.undo();
    expect(JSON.stringify(e.getJSON())).toBe(before);
    expect(toolbarStateOf(stateOf(e)).canRedo).toBe(true);
    run.redo();
    expect(toolbarStateOf(stateOf(e)).bold).toBe(true);
  });

  it.each(BLOCK_STYLES)("block style $key gives the same document", (style) => {
    const [a, b] = [editorWith(), editorWith()];
    toolbarCommands(a).setBlock(style.key);
    style.run(b);
    expect(a.getJSON()).toEqual(b.getJSON());
    expect(toolbarStateOf(stateOf(a)).block).toBe(style.key);
  });

  it("does nothing while the editor cannot be written in", () => {
    const e = editorWith();
    e.setEditable(false);
    const before = JSON.stringify(e.getJSON());
    const run = toolbarCommands(e);
    run.toggleBold(); run.setBlock("heading2"); run.toggleQuote();
    expect(JSON.stringify(e.getJSON())).toBe(before);
    expect(toolbarStateOf(stateOf(e)).editable).toBe(false);
  });

  it("has no block style claimed inside a quote, and never a numbered list", () => {
    const e = editorWith();
    toolbarCommands(e).toggleQuote();
    const state = toolbarStateOf(stateOf(e));
    expect(state.block).toBeNull();
    expect(state.numberedList).toBe(false);
  });

  it("keeps the labels and the shortcuts of the copied toolbar", () => {
    const e = editorWith();
    const groups = toolbarGroups(toolbarStateOf(stateOf(e)), toolbarCommands(e));
    const shown = groups.flatMap((g) => [...(g.choice?.options ?? []), ...g.actions].map((a) => ({ ...a, shortcut: "shortcut" in a ? a.shortcut : undefined, label: KEPT_LABELS[("id" in a ? a.id : a.value) as keyof typeof KEPT_LABELS] ?? a.label })));
    for (const tool of TOOLS.filter((t) => t.key !== "blockStyle")) {
      const action = shown.find((a) => a.label === tool.label);
      expect(action, tool.label).toBeTruthy();
      if (tool.keys) expect(action!.shortcut, tool.label).toBe(tool.keys.replace("Ctrl", "Control"));
    }
    for (const style of BLOCK_STYLES) expect(shown.some((a) => a.label === style.label), style.label).toBe(true);
  });

  it("keeps the copied toolbar's own name for the bar", () => {
    const e = editorWith();
    expect(KEPT_TOOLBAR_LABEL).toBe("Oblikovanje teksta");
    const html = renderToStaticMarkup(createElement(EditorToolbarHost, {
      state: toolbarStateOf(stateOf(e)), commands: toolbarCommands(e), label: KEPT_TOOLBAR_LABEL, labels: KEPT_LABELS, omit: ["numberedList"],
    }));
    expect(html).toContain('role="toolbar" aria-label="Oblikovanje teksta"');
  });

  // ED-06 (NF2-P23): Izvezi offers the print preview before the copy; the copy says how it went (prototype ACT.copy).
  it("offers the print preview and the copy in Izvezi", () => {
    const e = editorWith();
    expect(exportMenuItems(e).map((i) => [i.id, i.label, i.hint, !!i.disabled])).toEqual([
      ["docx", "Word (.docx)", "verzija s poslužitelja", false], ["print", "Pregled ispisa", "PDF i Word", false], ["copy", "Stavi tekst rada u međuspremnik", undefined, false],
      ["txt", "Obični tekst (.txt)", undefined, false],
    ]);
    expect(exportMenuItems(null).find((i) => i.id === "txt")!.disabled).toBe(true);
    expect(exportMenuItems(null).find((i) => i.id === "copy")!.disabled).toBe(true);
  });

  // NF-S-EVID-IZVOZ-WEB: Izvezi offers the student's own evidence, before submission too; off until the document is known.
  it("offers Preuzmi svoju evidenciju in Izvezi once the work's document is known", () => {
    expect(evidenceMenuItem("rad-1")).toEqual({ id: "evidence", label: "Preuzmi svoju evidenciju", hint: "nije predaja", disabled: false });
    expect(evidenceMenuItem(undefined).disabled).toBe(true);
  });

  // ED-44 (P2-16): every "Umetni" item of the prototype is there; those the host cannot do yet are off, never hidden.
  it("shows the prototype's whole Umetni, with what is not there yet disabled", () => {
    // ED-92: Navod and Novi izvor are the host's own items now, in the prototype's first places.
    const items = withPendingInserts([
      { id: "newSource", label: "Novi izvor" },
      { id: "cite", label: "Navod" },
      { id: "footnote", label: "Fusnota" },
      // F4-PM2-R05: Slika is the host's own item now (image/ImageHost), not a pending one.
      { id: "image", label: "Slika" },
      // ED-84: Tablica is the host's own item now (table/TableHost), placed in the prototype's order.
      { id: "table", label: "Tablica" },
      { id: "hole", label: "Za provjeru" },
      { id: "workParts", label: "Dijelovi rada", disabled: true },
    ]);
    // The prototype's items first, then a separator, then the host's own.
    expect(items.map((i) => ("kind" in i ? "---" : i.label))).toEqual([
      "Navod", "Novi izvor", "Tablica", "Slika", "Fusnota", "Za provjeru", "Vlastite fraze", "Inačica odlomka", "---", "Dijelovi rada",
    ]);
    const rows = items.filter((i): i is Exclude<typeof i, { kind: string }> => !("kind" in i));
    // The prototype's hints stand beside the items that are on.
    expect(rows.find((i) => i.id === "newSource")!.hint).toBe("dodaj i odmah citiraj");
    expect(rows.find((i) => i.id === "cite")!.hint).toBe("@");
    for (const id of PENDING_INSERTS) {
      expect(rows.find((i) => i.id === id)).toMatchObject({ disabled: true, hint: "nedostupno" });
    }
    expect(PENDING_INSERTS as readonly string[]).not.toContain("cite");
    expect(PENDING_INSERTS as readonly string[]).not.toContain("newSource");
    expect(PENDING_INSERTS as readonly string[]).not.toContain("table");
    expect(rows.find((i) => i.id === "table")!.disabled).toBeUndefined();
    expect(rows.find((i) => i.id === "cite")!.disabled).toBeUndefined();
    expect(rows.find((i) => i.id === "footnote")!.disabled).toBeUndefined();
    expect(rows.find((i) => i.id === "workParts")!.disabled).toBe(true);
  });

  it("keeps the host's own item when it can do one of the pending ones", () => {
    const items = withPendingInserts([{ id: "phrase", label: "Vlastite fraze" }]);
    expect(items.filter((i) => "id" in i && i.id === "phrase")).toEqual([{ id: "phrase", label: "Vlastite fraze", hint: "/fraza" }]);
  });

  it("says how the copy went", () => {
    expect(copyToastText(true)).toBe("Tekst je stavljen u međuspremnik.");
    expect(copyToastText(false)).toBe("Nije uspjelo. Označite tekst i upotrijebite Ctrl+C.");
  });
});

// F4-EDI-R01: "Numerirani popis" is offered only where the schema has the v4 numbered list item.
describe("numbered list on the student toolbar", () => {
  function editorV4(): Editor {
    const element = document.createElement("div");
    document.body.append(element);
    const e = new Editor({
      element, extensions: createEditorExtensionsV4(),
      content: { type: "doc", content: [{ type: "paragraph", attrs: { [NODE_ID_ATTRIBUTE]: ID }, content: [{ type: "text", text: "Ogledna stavka." }] }] },
    });
    e.commands.setTextSelection(3);
    made.push(e);
    return e;
  }
  const bar = (e: Editor) => renderToStaticMarkup(createElement(EditorToolbarHost, {
    state: toolbarStateOf(stateOf(e), inNumberedList(e)), commands: toolbarCommands(e), label: KEPT_TOOLBAR_LABEL, labels: KEPT_LABELS, omit: omittedTools(e),
  }));

  it("is left out under v3, and its command changes nothing there", () => {
    const e = editorWith();
    expect(hasNumberedList(e)).toBe(false);
    expect(omittedTools(e)).toEqual(["numberedList"]);
    expect(bar(e)).not.toContain("Numerirani popis");
    const before = JSON.stringify(e.getJSON());
    toolbarCommands(e).toggleNumberedList();
    expect(JSON.stringify(e.getJSON())).toBe(before);
    expect(inNumberedList(e)).toBe(false);
  });

  it("is offered under v4 and turns the paragraph into an item and back", () => {
    const e = editorV4();
    expect(hasNumberedList(e)).toBe(true);
    expect(omittedTools(e)).toEqual([]);
    expect(bar(e)).toContain("Numerirani popis");
    toolbarCommands(e).toggleNumberedList();
    expect(e.getJSON().content?.[0]?.type).toBe("orderedItem");
    expect(e.state.doc.firstChild?.textContent).toBe("Ogledna stavka.");
    expect(inNumberedList(e)).toBe(true);
    expect(toolbarStateOf(stateOf(e), inNumberedList(e)).numberedList).toBe(true);
    toolbarCommands(e).toggleNumberedList();
    expect(e.getJSON().content?.[0]?.type).toBe("paragraph");
    expect(inNumberedList(e)).toBe(false);
  });

  it("does nothing under v4 while the editor cannot be written in", () => {
    const e = editorV4();
    e.setEditable(false);
    const before = JSON.stringify(e.getJSON());
    toolbarCommands(e).toggleNumberedList();
    expect(JSON.stringify(e.getJSON())).toBe(before);
  });

  it("offers nothing without an editor", () => {
    expect(hasNumberedList(null)).toBe(false);
    expect(omittedTools(null)).toEqual(["numberedList"]);
  });
});
