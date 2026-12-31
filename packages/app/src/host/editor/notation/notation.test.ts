import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { checkNotation, findSymbols, readNotation, symbolsOf, writeNotation } from "./notation";

const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { group: "block", content: "inline*" },
    heading: { group: "block", content: "inline*", attrs: { level: { default: 1 }, nodeId: { default: null } } },
    formula: { group: "block", atom: true, attrs: { tex: {}, nodeId: { default: null } } },
    inlineFormula: { group: "inline", inline: true, atom: true, attrs: { tex: {} } },
    text: { group: "inline" },
  },
  marks: { bold: {} },
});
const p = (...content: (string | ReturnType<typeof schema.node>)[]) =>
  schema.node("paragraph", null, content.map((c) => typeof c === "string" ? schema.text(c) : c));
const h = (level: number, text: string) => schema.node("heading", { level }, schema.text(text));
const formula = (tex: string, nodeId: string) => schema.node("formula", { tex, nodeId });
const doc = (...content: ReturnType<typeof schema.node>[]) => schema.node("doc", null, content);
const written = (node: ReturnType<typeof doc>, rows: { symbol: string; meaning: string }[]) => {
  const tr = EditorState.create({ doc: node }).tr;
  expect(writeNotation(tr, rows)).toBe(true);
  return tr.doc;
};
const lines = (node: ReturnType<typeof doc>) => { const out: string[] = []; node.forEach((n) => out.push(n.textContent)); return out; };

describe("symbols of a formula", () => {
  it("reads letters, Greek letters and their indices", () => {
    expect(symbolsOf("v_0 = \\frac{s}{t} + \\sigma_{x}")).toEqual(["v₀", "s", "t", "σ_x"]);
    expect(symbolsOf("\\sigma_{\\text{max}} \\cdot \\bar{x} \\cdot \\mathrm{Re}")).toEqual(["σ_max", "x\u0304", "Re"]);
  });
  it("leaves out functions, units, words and the differential", () => {
    expect(symbolsOf("\\sin \\alpha + \\SI{9.81}{m/s^2} + \\text{kada} + \\mathrm{d}t + \\ce{H2O}")).toEqual(["α", "t"]);
  });
});

describe("the list in the work", () => {
  const work = doc(h(1, "Naslov"), h(2, "Uvod"), p("Brzina ", schema.node("inlineFormula", { tex: "v_0" }), "."), formula("s = v_0 t", "aaaaaaaa-aaaa-4aaa-8aaa-000000000001"));

  it("finds the symbols with the numbers of their formulas", () => {
    expect(findSymbols(work)).toEqual([
      { symbol: "s", formulas: ["(1)"] }, { symbol: "t", formulas: ["(1)"] }, { symbol: "v₀", formulas: ["(1)"] },
    ]);
  });
  it("writes only what the student named, before the first chapter, and reads it back", () => {
    const next = written(work, [{ symbol: "s", meaning: " put " }, { symbol: "t", meaning: "" }, { symbol: "v₀", meaning: "početna brzina" }]);
    expect(lines(next).slice(0, 5)).toEqual(["Naslov", "Popis oznaka", "s: put", "v₀: početna brzina", "Uvod"]);
    expect(readNotation(next)).toEqual([{ symbol: "s", meaning: "put" }, { symbol: "v₀", meaning: "početna brzina" }]);
  });
  it("keeps a dedication in front of the notation list without acknowledgments", () => {
    const before = doc(h(1, "Naslov"), h(2, "Posveta"), p("Obitelji."), h(2, "Uvod"));
    const next = written(before, [{ symbol: "s", meaning: "put" }]);
    expect(lines(next)).toEqual(["Naslov", "Posveta", "Obitelji.", "Popis oznaka", "s: put", "Uvod"]);
  });
  it("replaces its own rows, keeps formatting of an unchanged one and leaves later text alone", () => {
    const bold = schema.node("paragraph", null, [schema.text("s: put", [schema.mark("bold")])]);
    const before = doc(h(2, "Popis oznaka"), bold, p("t: vrijeme"), p("Napomena: ovo je tekst rada."));
    const next = written(before, [{ symbol: "s", meaning: "put" }, { symbol: "t", meaning: "trajanje" }]);
    expect(lines(next)).toEqual(["Popis oznaka", "s: put", "t: trajanje", "Napomena: ovo je tekst rada."]);
    expect(next.child(1).firstChild!.marks).toHaveLength(1);
  });
  it("is removed when no symbol has a meaning", () => {
    const before = doc(h(2, "Popis oznaka"), p("s: put"), h(2, "Uvod"));
    expect(lines(written(before, [{ symbol: "s", meaning: "" }]))).toEqual(["Uvod"]);
  });
});

describe("consistency", () => {
  it("names a symbol with two meanings and a meaning with two symbols", () => {
    expect(checkNotation([
      { symbol: "v", meaning: "brzina" }, { symbol: "v", meaning: "volumen" }, { symbol: "u", meaning: "Brzina." },
    ])).toEqual([
      "Oznaka v ima različita značenja: brzina, volumen.",
      "Pojam „brzina” ima različite oznake: v, u.",
    ]);
    expect(checkNotation([{ symbol: "v", meaning: "brzina" }, { symbol: "s", meaning: "" }])).toEqual([]);
  });
});
