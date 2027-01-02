import { describe, expect, it } from "vitest";

import { afterConfirm, afterNotebook, afterPreview, carriedFormatting, editorContent, lostFormatting, notebookContent, notSaved, START, summarizeDocxReview } from "./import-model";

import type { DocxReview } from "../../../../../../src/client/import";

// ED-20 (NF2-P19): invented text only.
const preview = {
  importId: "22222222-2222-4222-8222-222222222222", manifestSha256: "a".repeat(64), format: "docx" as const, fileName: "rad.docx",
  blocks: [{ type: "paragraph" as const, children: [{ type: "text" as const, text: "Ogledni odlomak.", marks: [] }] }],
  words: 2, expiresAt: "2026-11-25T12:00:00.000Z",
};

describe("import flow", () => {
  it("shows the preview first and maps refusals to the choose step with the prototype's text", () => {
    expect(afterPreview({ kind: "preview", preview })).toEqual({ step: "preview", preview });
    expect(afterPreview({ kind: "refused", reason: "type" })).toEqual({ step: "choose", error: "Podržani su samo .docx i .pdf." });
    expect(afterPreview({ kind: "refused", reason: "tooLarge" })).toEqual({ step: "choose", error: "Datoteka je veća od 2 MB. Odaberite manju ili zalijepite tekst." });
    expect(afterPreview({ kind: "notAllowed" })).toEqual({ step: "choose", error: "Uvoz za ovaj rad nije dopušten." });
  });
  it("finishes with the words, keeps the preview on a passing failure and starts over when expired or changed", () => {
    const busy = { step: "confirming" as const, preview };
    expect(afterConfirm(busy, { kind: "confirmed", eventId: "e-1" })).toEqual({ step: "done", words: 2 });
    expect(afterConfirm(busy, { kind: "unavailable" })).toMatchObject({ step: "preview", preview });
    expect(afterConfirm(busy, { kind: "expired" })).toEqual({ step: "choose", error: "Pregled je istekao. Odaberite datoteku ponovno." });
    expect(afterConfirm(busy, { kind: "changed" })).toEqual({ step: "choose", error: "Rad se u međuvremenu promijenio. Odaberite datoteku ponovno." });
    expect(afterConfirm(START, { kind: "confirmed", eventId: "e-1" })).toEqual(START);
  });
});

describe("DOCX review summary", () => {
  it("counts present structures independently of omitted elements", () => {
    expect(summarizeDocxReview({
      content: { schemaVersion: 4, sources: [], nodes: [
        { type: "heading", id: "h1", level: 1, children: [{ type: "text", text: "Naslov", marks: ["imported"] }] },
        { type: "quote", id: "q1", children: [{ type: "footnote", text: "Bilješka" }] },
        { type: "bulletItem", id: "b1", children: [{ type: "footnote", text: "Još jedna" }] },
        { type: "table", id: "t1", rows: [["Tekst"]], header: false, stripes: false, landscape: false },
      ] },
      omitted: [{ omittedKind: "table", count: 3 }, { omittedKind: "textBox", count: 1 }],
    })).toEqual({
      present: { heading: 1, footnote: 2, table: 1, paragraph: 0, bulletItem: 1, orderedItem: 0, quote: 1, underline: 0, formula: 0, image: 0, citation: 0 },
      lists: { levels: 1, styles: [], starts: [] },
      omitted: [{ omittedKind: "table", count: 3 }, { omittedKind: "textBox", count: 1 }],
    });
    expect(summarizeDocxReview({ content: { schemaVersion: 4, sources: [], nodes: [] }, omitted: [] }))
      .toEqual({ present: { heading: 0, footnote: 0, table: 0, paragraph: 0, bulletItem: 0, orderedItem: 0, quote: 0, underline: 0, formula: 0, image: 0, citation: 0 }, lists: { levels: 0, styles: [], starts: [] }, omitted: [] });
  });

  it("names the formatting left out, adds up kinds it does not know and keeps characters of a symbol font and hidden text apart", () => {
    expect(lostFormatting([
      { kind: "alignment", count: 1 }, { kind: "color", count: 1200 }, { kind: "constructor", count: 2 },
      { kind: "laterKind", count: 3 }, { kind: "strikethrough", count: 4 }, { kind: "symbol", count: 5 }, { kind: "hiddenText", count: 6 },
    ])).toEqual({ symbols: 5, hidden: 6, formats: [["precrtano", 4], ["boja teksta", 1200], ["poravnanje", 1], ["drugo oblikovanje", 5]] });
    for (const nothing of [undefined, []]) expect(lostFormatting(nothing)).toEqual({ symbols: 0, hidden: 0, formats: [] });
  });

  const text = (value: string, ...marks: ("bold" | "underline" | "imported")[]) => ({ type: "text" as const, text: value, marks: [...marks, "imported" as const] });
  const v5 = (nodes: Extract<DocxReview["content"], { schemaVersion: 5 }>["nodes"], omitted: DocxReview["omitted"] = []): DocxReview =>
    ({ content: { schemaVersion: 5, sources: [], nodes }, omitted });

  it("counts underlined parts, both kinds of formula and what the file says of its lists", () => {
    const review = v5([
      { type: "paragraph", id: "p1", children: [
        text("Jedan ", "underline"), text("dio", "bold", "underline"), text(" i "), text("drugi", "underline"), { type: "inlineFormula", tex: "x^2" },
      ] },
      { type: "formula", id: "f1", tex: "a+b" },
      { type: "orderedItem", id: "o1", listStyle: "lowerLetterParen", start: 3, children: [text("Treća")] },
      { type: "orderedItem", id: "o2", level: 1, listStyle: "lowerLetterParen", children: [text("Ispod nje")] },
      { type: "bulletItem", id: "b1", listStyle: "dash", children: [text("Crtica")] },
    ]);
    expect(summarizeDocxReview(review)).toMatchObject({
      present: { paragraph: 1, underline: 2, formula: 2, orderedItem: 2, bulletItem: 1, image: 0 },
      lists: { levels: 2, styles: ["lowerLetterParen", "dash"], starts: [3] },
    });
    expect(notSaved(review)).toEqual(["underline", "formula", "lists"]);
  });
  it("names the look the content carries and the import does not keep, once for neighbouring runs", () => {
    const marked = (value: string, ...marks: ("bold" | "strike" | "sup" | "sub")[]) => ({ type: "text" as const, text: value, marks: [...marks, "imported" as const] });
    const { content } = v5([
      { type: "paragraph", id: "p1", align: "center", indent: 2, children: [marked("Stari ", "strike"), marked("dio", "bold", "strike"), marked(" m"), marked("2", "sup")] },
      { type: "paragraph", id: "p2", align: "left", children: [marked("Lijevo", "strike"), marked("1", "sub")] },
      { type: "paragraph", id: "p3", align: "right", children: [] },
      { type: "heading", id: "h1", level: 1, layout: { keepNext: true }, children: [text("Naslov", "underline")] },
    ] as never);
    expect(lostFormatting([{ kind: "color", count: 1 }, ...carriedFormatting(content)]).formats).toEqual([
      ["precrtano", 2], ["boja teksta", 1], ["eksponent", 1], ["indeks", 1], ["poravnanje", 1], ["uvlaka", 1], ["drugo oblikovanje", 1],
    ]);
    expect(carriedFormatting(v5([{ type: "paragraph", id: "p1", children: [text("Tekst", "bold", "underline")] }]).content)).toEqual([]);
    expect(carriedFormatting(v5([{ type: "paragraph", id: "p1", children: [text("a\tb\tc"), { type: "hardBreak" }, text("d")] }, { type: "horizontalRule", id: "r1" }]).content))
      .toEqual(expect.arrayContaining([{ kind: "tab", count: 2 }, { kind: "lineBreak", count: 1 }, { kind: "horizontalRule", count: 1 }]));
  });
  it("names only what this file loses, and pictures also when the review left them out", () => {
    expect(notSaved(v5([{ type: "paragraph", id: "p1", children: [text("Običan tekst.")] }, { type: "bulletItem", id: "b1", children: [text("Stavka")] }]))).toEqual([]);
    expect(notSaved(v5([], [{ omittedKind: "image", count: 2 }]))).toEqual(["image"]);
    expect(notSaved(v5([], [{ omittedKind: "comment", count: 1 }]))).toEqual([]);
    // The v4 review reads as before.
    expect(notSaved({ content: { schemaVersion: 4, sources: [], nodes: [] }, omitted: [{ omittedKind: "image", count: 1 }] })).toEqual([]);
  });
});

describe("editorContent", () => {
  it("keeps headings, marks and block kinds, drops server ids and empty text", () => {
    expect(editorContent([
      { type: "heading", level: 2, children: [{ type: "text", text: "Uvod", marks: [] }] },
      { type: "quote", children: [{ type: "text", text: "Navod", marks: ["italic"] }, { type: "text", text: "", marks: [] }] },
      { type: "bulletItem", children: [{ type: "text", text: "Stavka", marks: ["bold", "italic"] }] },
    ])).toEqual([
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Uvod" }] },
      { type: "quote", content: [{ type: "text", text: "Navod", marks: [{ type: "italic" }] }] },
      { type: "bulletItem", content: [{ type: "text", text: "Stavka", marks: [{ type: "bold" }, { type: "italic" }] }] },
    ]);
  });
});

describe("notebook import (7b)", () => {
  const book = (cells: unknown[]) => JSON.stringify({ metadata: { kernelspec: { language: "python" } }, cells });
  it("previews the blocks, counts what was dropped and refuses a bad file back to the choose step", () => {
    const state = afterNotebook("izmisljeno.ipynb", book([
      { cell_type: "markdown", source: "# Naslov" },
      { cell_type: "code", source: "print(1)", outputs: [{ output_type: "display_data", data: { "text/html": "<b>1</b>" } }] },
    ]));
    expect(state).toMatchObject({ step: "notebook", fileName: "izmisljeno.ipynb", discarded: 1 });
    expect(afterNotebook("a.ipynb", "{")).toEqual({ step: "choose", error: "Bilježnicu nije moguće pročitati. Provjerite je li ispravna." });
    expect(afterNotebook("a.ipynb", book([]))).toEqual({ step: "choose", error: "U bilježnici nema teksta ni kôda za uvoz." });
  });
  it("makes editor content where every text run carries the imported mark", () => {
    const state = afterNotebook("a.ipynb", book([{ cell_type: "markdown", source: "<script>x</script>" }, { cell_type: "code", source: "a = 1", outputs: [] }]));
    if (state.step !== "notebook") throw new Error("expected a preview");
    const imported = [{ type: "imported" }];
    expect(notebookContent(state.blocks)).toEqual([
      { type: "paragraph", content: [{ type: "text", text: "<script>x</script>", marks: imported }] },
      { type: "codeBlock", attrs: { language: "python", caption: null }, content: [{ type: "text", text: "a = 1", marks: imported }] },
    ]);
  });
});
