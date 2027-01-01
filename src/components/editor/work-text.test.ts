import { getSchema, getText } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { createEditorExtensionsV2, createEditorExtensionsV3, createEditorExtensionsV5 } from "@/editor";
import { FIXTURE_V4 } from "../../../packages/editor-core/src/document/document/fixture-v4";
import { canonicalToTiptapV4 } from "../../../packages/editor-core/src/editor/interop-v4";
import { workText } from "./work-text";

// Invented text only.
const v5 = getSchema(createEditorExtensionsV5());
const SOURCE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TABLE = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const text = (value: string) => ({ type: "text", text: value });
const note = (value: string, content?: unknown) => ({ type: "footnote", attrs: { text: value, ...(content === undefined ? {} : { content }) } });
const paragraph = (...content: unknown[]) => ({ type: "paragraph", content });
const sheet = (content: unknown[], attrs: Record<string, unknown> = {}, schema = v5) => schema.nodeFromJSON({ type: "doc", attrs, content });

describe("workText", () => {
  it("a sheet with text alone reads exactly as the editor's own text, empty paragraphs included", () => {
    for (const schema of [getSchema(createEditorExtensionsV2()), v5]) {
      const doc = sheet([paragraph(text("Uvod u ogledni rad.")), { type: "paragraph" }, paragraph(text("Drugi odlomak."))], {}, schema);
      expect(workText(doc)).toBe("Uvod u ogledni rad.\n\n\n\nDrugi odlomak.");
      expect(workText(doc)).toBe(getText(doc));
    }
  });

  it("marks footnotes [n] in order and lists them at the end, numbered afresh on every call", () => {
    const doc = sheet([paragraph(text("Uvod"), note("Ogledna bilješka A.")), paragraph(text("Kraj"), note("Ogledna bilješka B."))], {}, getSchema(createEditorExtensionsV3()));
    const expected = "Uvod[1]\n\nKraj[2]\n\n[1] Ogledna bilješka A.\n[2] Ogledna bilješka B.";
    expect(workText(doc)).toBe(expected);
    expect(workText(doc)).toBe(expected);
  });

  it("writes a table a row per line with its title and source, and names it where the text points at it", () => {
    const doc = sheet([
      paragraph(text("Vidi "), { type: "crossReference", attrs: { targetId: TABLE } }, text(".")),
      { type: "table", attrs: { nodeId: TABLE, header: true, stripes: false, landscape: false, rows: [["Grad", "Broj"], ["Ogledni\ngrad", "12"], ["", "7"]], title: "Ogledni podaci", source: "ogledni popis" } },
      paragraph(text("Kraj.")),
    ]);
    expect(workText(doc)).toBe("Vidi Tablica 1.\n\nTablica 1. Ogledni podaci\nGrad\tBroj\nOgledni grad\t12\n\t7\nIzvor: ogledni popis\n\nKraj.");
  });

  it("writes what pictures, formulas and code keep beside the text", () => {
    const doc = sheet([
      { type: "image", attrs: { widthPercent: 100, align: "center", landscape: false, title: "Ogledna slika", alt: "Kvadrat na papiru", source: "Izvor: vlastita izrada" } },
      { type: "formula", attrs: { tex: "a^2 + b^2" } },
      paragraph(text("gdje je "), { type: "inlineFormula", attrs: { tex: "a > 0" } }, text(", "), { type: "field", attrs: { field: "date" } }),
      { type: "codeBlock", attrs: { caption: "Ogledni ispis" }, content: [text("x = 1\ny = 2")] },
      { type: "music", attrs: { notation: "abc", source: "X:1\nK:C", caption: "Ljestvica" } },
      { type: "pageBreak" },
      { type: "box", attrs: { kind: "example" }, content: [paragraph(text("Prvi.")), paragraph(text("Drugi."))] },
    ]);
    expect(workText(doc)).toBe("Ogledna slika\nKvadrat na papiru\nIzvor: vlastita izrada\n\na^2 + b^2\n\ngdje je a > 0, [datum]\n\nOgledni ispis\nx = 1\ny = 2\n\nLjestvica\nX:1\nK:C\n\nPrvi.\n\nDrugi.");
  });

  it("names a citation by its source, in the text and in a footnote", () => {
    const cited = { sourceId: SOURCE, locator: "str. 5" };
    const doc = sheet([paragraph(text("Tvrdnja "), { type: "citation", attrs: cited }, note("Usporedi", [{ type: "text", text: "Usporedi ", marks: [] }, { type: "citation", sourceId: SOURCE }]))],
      { sources: [{ id: SOURCE, type: "book", authors: [{ kind: "person", family: "Ogledni", given: "Autor" }], year: 2020, title: "Ogledna knjiga", place: "Zagreb", publisher: "Ogledni nakladnik" }] });
    expect(workText(doc)).toBe("Tvrdnja [Ogledni 2020, str. 5][1]\n\n[1] Usporedi [Ogledni 2020]");
  });

  it("leaves out no text of a document with every node of the contract", () => {
    const out = workText(v5.nodeFromJSON(canonicalToTiptapV4(FIXTURE_V4)));
    const kept: string[] = [];
    const collect = (value: unknown, key = ""): void => {
      if (Array.isArray(value)) value.forEach((item) => collect(item, key));
      else if (typeof value === "object" && value !== null) Object.entries(value).forEach(([name, item]) => { if (name !== "marks") collect(item, name); });
      else if (typeof value === "string" && ["text", "tex", "title", "caption", "source", "rows", "alt"].includes(key)) kept.push(value);
    };
    collect(FIXTURE_V4.nodes);
    expect(kept.length).toBeGreaterThan(10);
    expect(kept.filter((value) => !out.includes(value))).toEqual([]);
  });
});
