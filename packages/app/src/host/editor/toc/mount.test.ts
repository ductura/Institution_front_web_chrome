// @vitest-environment jsdom
// PIL-K-SADRZAJ: the table of contents follows the document's headings and a click
// jumps to the chosen heading; the student's editor mounts it and not the old outline.
import { Editor } from "@tiptap/core";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { Node as PmNode } from "@tiptap/pm/model";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ChapterNumbers, ChapterMove } from "../../../../../editor-core/src/outline/index.ts";
import { createEditorExtensions, createEditorExtensionsV4, NODE_ID_ATTRIBUTE } from "../../../../../editor-core/src/editor/schema";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { pagedPlugin, PAGED_KEY } from "../paged/paged-plugin";
import { imageViewPlugin } from "../image/image-view";
import { TableOfContentsHost } from "./TableOfContentsHost";
import { FIXTURE_V4, nid } from "../../../../../editor-core/src/document/document/fixture-v4";
import { canonicalToTiptapV4 } from "../../../../../editor-core/src/editor/interop-v4";
import { PRIKAZI_IDLE_MS, SheetToc } from "./SheetToc";
import { resetSheetTocForTest, setSheetToc, sheetTocKey } from "./sheet-toc";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const doc = (blocks: ReadonlyArray<readonly [1 | 2 | "p", string]>) => ({
  type: "doc",
  content: blocks.map(([kind, text], i) => ({
    type: kind === "p" ? "paragraph" : "heading",
    attrs: kind === "p" ? { [NODE_ID_ATTRIBUTE]: ID(i + 1) } : { [NODE_ID_ATTRIBUTE]: ID(i + 1), level: kind },
    content: [{ type: "text", text }],
  })),
});

let host: HTMLDivElement | null = null;
let editor: Editor | null = null;
afterEach(() => { host?.remove(); host = null; editor?.destroy(); editor = null; });

const labels = () => Array.from(host!.querySelectorAll("button")).map((b) => b.textContent ?? "");

describe("TableOfContentsHost over a live editor", () => {
  it("lists the headings, follows a new heading and jumps to the chosen one", async () => {
    editor = new Editor({
      element: document.createElement("div"),
      extensions: [...createEditorExtensions(), ChapterNumbers, ChapterMove],
      content: doc([[1, "Uvod"], ["p", "Prvi ogledni odlomak."], [1, "Okvir"], ["p", "Drugi odlomak."]]),
    });
    host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => { root.render(createElement(TableOfContentsHost, { editor: editor as never })); });
    expect(labels().some((l) => l.includes("Uvod"))).toBe(true);
    expect(labels().some((l) => l.includes("Okvir"))).toBe(true);

    await act(async () => { editor!.commands.setContent(doc([[1, "Uvod"], [1, "Okvir"], [2, "Novi podnaslov"]])); });
    expect(labels().some((l) => l.includes("Novi podnaslov"))).toBe(true);

    const target = Array.from(host.querySelectorAll("button")).find((b) => b.textContent?.includes("Okvir"))!;
    await act(async () => { target.click(); });
    const { $from } = editor.state.selection;
    expect($from.parent.type.name).toBe("heading");
    expect($from.parent.textContent).toBe("Okvir");
    await act(async () => { root.unmount(); });
  });
});

describe("the student's editor", () => {
  const read = (...p: string[]) => readFileSync(join(import.meta.dirname, ...p), "utf8");
  const work = read("..", "..", "student", "WorkEditorPage.tsx");
  // ED-PROTO-JEDNAKO (L1): the structure is the one list in the rail; the second list (TableOfContentsMount) is gone and its
  // "Kopiraj sadržaj rada" is the ⧉ in the head of "Struktura" (CopyTocButton).
  it("has no second table of contents in the left panel and never the old HeadingOutline", () => {
    expect(work).toMatch(/chapter: <ChapterPanel /);
    expect(work).not.toMatch(/TableOfContentsMount/);
    expect(work).not.toMatch(/HeadingOutline/);
    expect(read("..", "..", "..", "..", "..", "..", "src", "components", "editor", "EditorPageWork.tsx")).not.toMatch(/HeadingOutline/);
  });
});

describe("SheetToc over a live V4 editor", () => {
  it("numbers captions on the paper even without the contents and keeps stored titles unchanged", async () => {
    const table = FIXTURE_V4.nodes.find((node) => node.type === "table")!;
    const image = FIXTURE_V4.nodes.find((node) => node.type === "image")!;
    const work = { ...FIXTURE_V4, nodes: [
      { ...image, title: "Slika 12. Kompost" }, { ...table, title: "Tablica 7: Zbroj", merges: undefined, cellFills: undefined },
      { ...image, id: nid(ID(101)), title: "" }, { ...table, id: nid(ID(102)), title: "" },
      FIXTURE_V4.nodes.find((node) => node.type === "paragraph")!,
    ] };
    editor = new Editor({
      element: document.createElement("div"),
      enableCoreExtensions: V4_CORE_EXTENSIONS,
      extensions: createEditorExtensionsV4(),
      content: canonicalToTiptapV4(work),
    });
    editor.registerPlugin(imageViewPlugin(() => undefined));
    const before = editor.getJSON();
    const captions = () => [...editor!.view.dom.querySelectorAll("caption, figcaption")].map((c) => c.textContent);
    host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const key = sheetTocKey("synthetic", "captions");
    setSheetToc(key, false, () => null);
    try {
      await act(async () => { root.render(createElement(SheetToc, { editor, scope: "synthetic", documentId: "captions" })); });
      expect(host.textContent).toBe("");
      expect(captions()).toEqual(["Slika 1. Kompost", "Tablica 1. Zbroj", "Slika 2. bez naslova", "Tablica 2. bez naslova"]);
      expect(editor.view.dom.querySelectorAll("figcaption[hidden]")).toHaveLength(0);
      expect(editor.getJSON()).toEqual(before);
      const current = editor;
      const original = captions();
      await act(async () => {
        current.view.dispatch(current.state.tr.setNodeMarkup(0, undefined, { ...current.state.doc.child(0).attrs, widthPercent: 41 }));
      });
      expect(captions()).toEqual(original);
      const grid = current.view.dom.querySelector("table");
      await act(async () => {
        const cell = grid!.querySelector<HTMLElement>("td[data-row]")!;
        cell.focus();
        cell.textContent = "Ogledni grad";
        cell.dispatchEvent(new Event("input", { bubbles: true }));
      });
      expect(JSON.stringify(current.getJSON())).toContain("Ogledni grad");
      expect(current.view.dom.querySelector("table")).toBe(grid);
      expect(captions()).toEqual(original);
      const lookups = vi.spyOn(current.view, "nodeDOM");
      await act(async () => {
        for (const letter of "abc") current.view.dispatch(current.state.tr.insertText(letter, 5));
      });
      expect(lookups).not.toHaveBeenCalled();
      lookups.mockRestore();
      await act(async () => { setSheetToc(key, true, () => null); });
      for (const caption of captions()) expect(host!.textContent).toContain(caption);
      await act(async () => { editor!.view.dispatch(editor!.state.tr.delete(0, 1)); });
      expect(captions()).toEqual(["Tablica 1. Zbroj", "Slika 1. bez naslova", "Tablica 2. bez naslova"]);
    } finally {
      await act(async () => { root.unmount(); });
      resetSheetTocForTest();
    }
  });

  // Prototype features.js 229 lists the tables and figures; stem.js 137 adds the code listings under them.
  it("lists only present element types, renumbers after moves and jumps without editing the document", async () => {
    const table = FIXTURE_V4.nodes.find((node) => node.type === "table")!;
    const image = FIXTURE_V4.nodes.find((node) => node.type === "image")!;
    const listing = FIXTURE_V4.nodes.find((node) => node.type === "codeBlock")!;
    const untitled = { ...table, id: nid(ID(100)), title: "" };
    const first = { ...FIXTURE_V4, nodes: [table, image, listing, untitled] };
    editor = new Editor({
      element: document.createElement("div"),
      extensions: createEditorExtensionsV4(),
      content: canonicalToTiptapV4(first),
    });
    host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const key = sheetTocKey("synthetic", "sheet-elements");
    setSheetToc(key, true, () => null);
    try {
      await act(async () => { root.render(createElement(SheetToc, { editor, scope: "synthetic", documentId: "sheet-elements" })); });
      const group = (title: string) => {
        const heading = [...host!.querySelectorAll("h2")].find((h) => h.textContent === title);
        return heading?.nextElementSibling ?? null;
      };
      expect(group("Popis tablica")?.textContent).toContain("Tablica 1. Kućno kompostiranje po gradovima");
      expect(group("Popis tablica")?.textContent).toContain("Tablica 2. bez naslova");
      expect(group("Popis slika")?.textContent).toContain("Slika 1. Kompostište u dvorištu");
      expect(group("Popis ispisa")?.textContent).toMatch(/^Ispis 1\. /);
      expect(host.textContent).toContain("Rad još nema naslova.");

      await act(async () => {
        const active = editor!;
        const moved = active.state.doc.child(0);
        const removedImage = active.state.doc.child(1);
        active.view.dispatch(active.state.tr.delete(moved.nodeSize, moved.nodeSize + removedImage.nodeSize));
        active.view.dispatch(active.state.tr.delete(0, moved.nodeSize));
        active.view.dispatch(active.state.tr.insert(active.state.doc.content.size, moved));
      });
      expect(group("Popis slika")).toBeNull();
      expect(group("Popis tablica")?.textContent).toContain("Tablica 1. bez naslova");
      const current = [...group("Popis tablica")!.querySelectorAll("button")].find((b) => b.textContent?.includes("Kućno"))!;
      expect(current.textContent).toContain("Tablica 2.");
      const before = editor.getJSON();
      await act(async () => { current.click(); });
      expect(editor.state.doc.nodeAt(editor.state.selection.from)?.attrs[NODE_ID_ATTRIBUTE]).toBe(table.id);
      expect(editor.getJSON()).toEqual(before);

      await act(async () => { editor!.commands.setContent(doc([[1, "Uvod"]])); });
      expect(group("Popis tablica")).toBeNull();
      expect(group("Popis slika")).toBeNull();
      expect(group("Popis ispisa")).toBeNull();
    } finally {
      await act(async () => { root.unmount(); });
      resetSheetTocForTest();
    }
  });

  it("uses the mapped image and table positions when the sheet redraws before the typing pause", async () => {
    const table = FIXTURE_V4.nodes.find((node) => node.type === "table")!;
    const figure = FIXTURE_V4.nodes.find((node) => node.type === "image")!;
    const para = FIXTURE_V4.nodes.find((node) => node.type === "paragraph")!;
    editor = new Editor({
      element: document.createElement("div"),
      extensions: createEditorExtensionsV4(),
      content: canonicalToTiptapV4({ ...FIXTURE_V4, nodes: [para, table, figure] }),
    });
    editor.registerPlugin(pagedPlugin());
    host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    setSheetToc(sheetTocKey("synthetic", "renumber"), true, () => null);
    vi.useFakeTimers();
    try {
      await act(async () => { root.render(createElement(SheetToc, { editor, scope: "synthetic", documentId: "renumber" })); });
      const lines = () => labels().filter((l) => l.startsWith("Tablica 1.") || l.startsWith("Slika 1."));
      await act(async () => { editor!.view.dispatch(editor!.state.tr.insertText("Dodatak", 1)); });
      const at = editor.state.doc.child(0).nodeSize;
      await act(async () => {
        editor!.view.dispatch(editor!.state.tr.setMeta(PAGED_KEY, {
          pages: 3, breaks: [{ pos: at, page: 2 }, { pos: at + 1, page: 3 }],
          labels: ["I", 1, 2], align: "center",
        }));
      });
      expect(lines().map((line) => line.slice(-1))).toEqual(["1", "2"]);
      await act(async () => { vi.advanceTimersByTime(PRIKAZI_IDLE_MS); });
      expect(lines().map((line) => line.slice(-1))).toEqual(["1", "2"]);
    } finally {
      vi.useRealTimers();
      await act(async () => { root.unmount(); });
      resetSheetTocForTest();
    }
  });

  // ZEL-WEB-EDITOR-LATENCIJA: typing does not walk the whole text for the tables and figures on every key.
  it("does not read the text again while plain text is typed, yet jumps to the table's new place", async () => {
    const table = FIXTURE_V4.nodes.find((node) => node.type === "table")!;
    const paragraph = FIXTURE_V4.nodes.find((node) => node.type === "paragraph")!;
    editor = new Editor({
      element: document.createElement("div"),
      extensions: createEditorExtensionsV4(),
      content: canonicalToTiptapV4({ ...FIXTURE_V4, nodes: [paragraph, table] }),
    });
    host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const key = sheetTocKey("synthetic", "sheet-typing");
    setSheetToc(key, true, () => null);
    vi.useFakeTimers();
    try {
      await act(async () => { root.render(createElement(SheetToc, { editor, scope: "synthetic", documentId: "sheet-typing" })); });
      // Other plugins may walk the text for their own reasons; only the walk for the list of tables and figures counts here.
      const listWalks: string[] = [];
      const walk = PmNode.prototype.descendants;
      const walks = vi.spyOn(PmNode.prototype, "descendants").mockImplementation(function (this: PmNode, ...args: Parameters<PmNode["descendants"]>) {
        if (new Error().stack?.includes("sheetPrikazi")) listWalks.push("sheetPrikazi");
        return walk.apply(this, args);
      });
      await act(async () => {
        for (const ch of "abcde") editor!.view.dispatch(editor!.state.tr.insertText(ch, 1));
      });
      expect(listWalks).toEqual([]);
      walks.mockRestore();

      const tableLine = () => [...host!.querySelectorAll("button")].find((b) => b.textContent?.includes("Kućno"))!;
      await act(async () => { tableLine().click(); });
      expect(editor.state.doc.nodeAt(editor.state.selection.from)?.attrs[NODE_ID_ATTRIBUTE]).toBe(table.id);

      // Once typing pauses, the list reads the text again and its lines carry the new places themselves.
      await act(async () => { vi.advanceTimersByTime(PRIKAZI_IDLE_MS); });
      editor.commands.setTextSelection(1);
      await act(async () => { tableLine().click(); });
      expect(editor.state.doc.nodeAt(editor.state.selection.from)?.attrs[NODE_ID_ATTRIBUTE]).toBe(table.id);
    } finally {
      vi.useRealTimers();
      await act(async () => { root.unmount(); });
      resetSheetTocForTest();
    }
  });
});
