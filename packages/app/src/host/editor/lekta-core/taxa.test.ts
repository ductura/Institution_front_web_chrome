import { Schema } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";

import { coreDocOf } from "./from-editor";
import { runCore } from "./report";

const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { group: "block", content: "text*" },
    heading: { group: "block", content: "text*", attrs: { level: { default: 1 } } },
    text: {},
  },
  marks: { italic: {}, code: {} },
});
const italic = (text: string) => schema.text(text, [schema.marks.italic!.create()]);
const p = (...parts: (string | ReturnType<typeof italic>)[]) =>
  schema.node("paragraph", null, parts.map((x) => (typeof x === "string" ? schema.text(x) : x)));
const found = (...blocks: ReturnType<typeof p>[]) => runCore(coreDocOf(schema.node("doc", null, blocks)), { wordMin: null, wordMax: null, requiredSections: [] })
  .findings.filter((f) => f.id.startsWith("taxon-")).map((f) => [f.id, f.values.name, f.block]);

describe("PRAZ-36: Latin names of species", () => {
  it("advises italics for a name in upright text, full or short, once per name", () => {
    expect(found(p("Uzorak je sadržavao Escherichia coli."), p("Soj E. coli i opet Escherichia coli.")))
      .toEqual([["taxon-italic", "Escherichia coli", 0], ["taxon-italic", "E. coli", 1]]);
  });

  it("says nothing about a name in italics or about ordinary pairs of words", () => {
    expect(found(p("Vrsta ", italic("Homo sapiens"), " i ", italic("E. coli"), "."), p("Ana Horvat piše Novi list. Canis lupusa nema na popisu."))).toEqual([]);
  });

  it("points out wrong capitals, and italics that cover only a part of the name", () => {
    expect(found(p(italic("Homo Sapiens"), " i ", italic("Canis"), " lupus.")))
      .toEqual([["taxon-form", "Homo sapiens", 0], ["taxon-italic", "Canis lupus", 0]]);
  });

  it("leaves the typed list of sources alone", () => {
    expect(found(p("Tekst."), schema.node("heading", { level: 1 }, [schema.text("Literatura")]), p("Horvat, A. (2020). Escherichia coli u vodi."))).toEqual([]);
  });
});
