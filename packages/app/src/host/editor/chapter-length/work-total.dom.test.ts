// @vitest-environment jsdom
import { Editor, Node } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { documentWordCountV4 } from "../../../../../editor-core/src/document/document/consumers-v4.ts";
import { tiptapToCanonicalV5 } from "../../../../../editor-core/src/editor/interop-v4.ts";
import { createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { BareEditorProvider } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { insertAcademicAtom } from "../../../../../../src/components/editor/footnotes/inline-atoms.ts";
import { chapterStats } from "../dialogs-b/chapter-stats";
import { RailFooter } from "../left/LeftSectionsHost";
import { chapterWords, workWordCounts } from "../left/word-counts";
import { docParts } from "../ogl-alati/doc-parts";
import { countWorkWords, mainBlocks } from "../ogl-alati/word-count";

async function footer(editor: Editor) {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () => {
      root.render(createElement(BareEditorProvider, {
        editor, children: createElement(RailFooter, { range: { min: 20, max: 30 }, dueAt: null }),
      }));
    });
    return host.querySelector("button[data-rail-foot] [data-foot-words]")?.textContent;
  } finally {
    await act(async () => { root.unmount(); });
    host.remove();
    vi.unstubAllGlobals();
  }
}

it("PL-E03: without the journal, the footer counts the preamble, headings and each chapter body once", async () => {
  const editor = new Editor({ extensions: createEditorExtensionsV5(), content:
    "<p>Tekst prije naslova.</p><h1>Prvo poglavlje</h1><p>Prva rečenica.</p><h2>Uža tema</h2><p>Slijede tri riječi.</p><h1>Zaključak</h1>" });
  try {
    const { doc } = editor.state;
    editor.commands.setTextSelection(doc.child(0).nodeSize + doc.child(1).nodeSize + 1 + "Prva".length);
    const tr = insertAcademicAtom(editor.state, 5, "footnote", { text: "Dvije riječi." });
    if (!tr) throw new Error("Missing footnote transaction");
    editor.view.dispatch(tr);
    const json = editor.getJSON();
    const result = tiptapToCanonicalV5(json);
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    const { nodes } = result.doc;
    const bodies = chapterWords(editor.state.doc);
    expect(bodies).toEqual([2, 3, 0]);
    const before = documentWordCountV4({ nodes: nodes.slice(0, 1) });
    const titles = documentWordCountV4({ nodes: nodes.filter(node => node.type === "heading") });
    const total = documentWordCountV4(result.doc);
    expect([before, titles, total]).toEqual([3, 5, 13]);
    expect(before + titles + bodies.reduce((a, b) => a + b, 0)).toBe(total);

    // Statistics omit titles and include the note. They still add up within their own scope.
    const { blocks } = docParts(json);
    const main = docParts({ content: mainBlocks(blocks) });
    const rows = chapterStats(blocks);
    expect(rows).toEqual({ before: 3, chapters: [4, 3, 0] });
    expect(countWorkWords(main.blocks, main.footnotes)).toMatchObject({
      words: rows.before + rows.chapters.reduce((a, b) => a + b, 0), footnoteWords: 2,
    });
    expect(await footer(editor)).toBe("13 od 20 riječi");
    expect(editor.getJSON()).toEqual(json);
  } finally { editor.destroy(); }
});

it("counts a work with no headings before the journal is available", async () => {
  const editor = new Editor({ extensions: createEditorExtensionsV5(), content: "<p>Tekst bez poglavlja.</p>" });
  try {
    expect(chapterWords(editor.state.doc)).toEqual([]);
    expect(await footer(editor)).toBe("3 od 20 riječi");
  } finally { editor.destroy(); }
});

it("shares the projection across reads of the same editor document", () => {
  const toJSON = vi.fn(() => ({ type: "doc", content: [
    { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Naslov" }] },
    { type: "paragraph", content: [{ type: "text", text: "Dvije riječi" }] },
  ] }));
  const doc = { toJSON, forEach: () => { throw new Error("Unexpected fallback"); } };
  expect(chapterWords(doc)).toEqual([2]);
  expect(workWordCounts(doc)).toEqual({ words: [2], total: 3 });
  expect(toJSON).toHaveBeenCalledTimes(1);
});

it("keeps the work scope when an editor-only atom prevents projection", async () => {
  const marker = Node.create({ name: "testMarker", group: "inline", inline: true, atom: true, renderHTML: () => ["span"] });
  const text = (value: string) => ({ type: "text", text: value });
  const editor = new Editor({ extensions: [...createEditorExtensionsV5(), marker], content: { type: "doc", content: [
    { type: "paragraph", content: [text("Prije")] },
    { type: "heading", attrs: { level: 1 }, content: [text("Naslov")] },
    { type: "paragraph", content: [text("jed"), { ...text("an"), marks: [{ type: "bold" }] }, { type: "testMarker" }, text("dva")] },
    { type: "table", attrs: { rows: [["tri", "četiri"]], header: false, stripes: false, landscape: false } },
    { type: "codeBlock", content: [text("ne ulazi")] },
    { type: "box", attrs: { kind: "remark" }, content: [
      { type: "paragraph", content: [text("pet")] }, { type: "paragraph", content: [text("šest")] },
    ] },
  ] } });
  try {
    expect(tiptapToCanonicalV5(editor.getJSON()).ok).toBe(false);
    expect(chapterWords(editor.state.doc)).toEqual([4]);
    expect(await footer(editor)).toBe("6 od 20 riječi");
  } finally { editor.destroy(); }
});

it("uses the available text of simple blocks but never counts a table's cell text", () => {
  const blocks = [
    { type: { name: "heading" }, textContent: "Naslov" },
    { type: { name: "paragraph" }, textContent: "Dvije riječi" },
    { type: { name: "table" }, textContent: "Sadržaj ćelije" },
  ];
  expect(workWordCounts({ toJSON: () => null, forEach: fn => blocks.forEach(fn) })).toEqual({ words: [2], total: 3 });
});
