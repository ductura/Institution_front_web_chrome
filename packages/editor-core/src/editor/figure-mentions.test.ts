import { getSchema } from "@tiptap/core";
import { expect, it } from "vitest";

import { FIXTURE_V4 } from "../document/document/fixture-v4";
import { crossReferenceTargets } from "./cross-references";
import { figureMentions } from "./figure-mentions";
import { NODE_ID_ATTRIBUTE } from "./interop";
import { canonicalToTiptapV4 } from "./interop-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "./schema";

const schema = getSchema(createEditorExtensionsV4());
const whole = schema.nodeFromJSON(canonicalToTiptapV4(FIXTURE_V4));
const block = (name: string) => whole.content.content.find((node) => node.type.name === name)!;
const table = block("table");
const image = block("image");
const heading = (title: string) => schema.nodes.heading!.create({ level: 1 }, schema.text(title));
const para = (...parts: (string | ReturnType<typeof schema.text>)[]) =>
  schema.nodes.paragraph!.create(null, parts.map((part) => (typeof part === "string" ? schema.text(part) : part)));
const ref = (targetId: unknown) => schema.nodes.crossReference!.create({ targetId });
const docOf = (...nodes: ReturnType<typeof para>[]) => schema.topNodeType.create(whole.attrs, nodes);
function said(name: "table" | "image", ...nodes: ReturnType<typeof para>[]) {
  const doc = docOf(...nodes);
  let pos = -1;
  doc.forEach((node, at) => { if (pos < 0 && node.type.name === name) pos = at; });
  return figureMentions(doc, pos)!.map(({ from, to }) => doc.textBetween(from, to, undefined, "[ref]"));
}

it("finds references and typed mentions in the order of the text, each with its chapter", () => {
  const doc = docOf(heading("Uvod"), para("Podaci su u tablici 1."), table, heading("Rasprava"), para("Kako kaže ", ref(table.attrs[NODE_ID_ATTRIBUTE]), " i tablica 1."));
  const found = figureMentions(doc, doc.child(0).nodeSize + doc.child(1).nodeSize)!;
  expect(found.map(({ from, to }) => doc.textBetween(from, to, undefined, "[ref]"))).toEqual(["tablici 1", "[ref]", "tablica 1"]);
  expect(found.map(({ chapter }) => chapter?.title)).toEqual(["Uvod", "Rasprava", "Rasprava"]);
});

it("reads every case of the word, lists and ranges, and a mention inside a footnote", () => {
  for (const text of ["Na slici 1 vidi se rast.", "Slika 1a prikazuje rast.", "Slike 1 i 2 pokazuju.", "Na slikama 3, 2 i 1 vidi se.", "(sl. 1)", "Slike 0–3 pokazuju."]) {
    expect(said("image", para(text), image), text).toHaveLength(1);
  }
  const note = schema.nodes.footnote!.create({ text: "Vidi sliku 1." });
  expect(said("image", para("Rast.", note), image)).toHaveLength(1);
});

it("tells a sentence that starts with the name from a caption typed by hand", () => {
  expect(said("table", para("Tablica 1. prikazuje odnos cijena."), table)).toHaveLength(1);
  expect(said("image", para("Slika 1. prikazuje rast."), image)).toHaveLength(1);
  for (const text of ["Tablica 1: odnos cijena", "Tablica 1. „Odnos cijena”", "Tablica 1.: Odnos cijena"]) {
    expect(said("table", para(text), table), text).toEqual([]);
  }
  // Only the name is left out: the rest of a caption can mention a table.
  expect(said("table", para("Tablica 2. Rast prema tablici 1"), table)).toHaveLength(1);
});

it("reads numbers written with a full stop in lists and ranges", () => {
  for (const text of ["Podaci iz tablica 2. i 1. pokazuju.", "Tablice 0. – 2. pokazuju.", "Tablice 3., 2. i 1. pokazuju."]) {
    expect(said("table", para(text), table), text).toHaveLength(1);
  }
  expect(said("table", para("Pad je u tablici 2. I 1 grad raste."), table)).toEqual([]);
});

it("leaves out other numbers, other kinds, headings, a typed caption and the table itself", () => {
  for (const text of ["Tablica 11 i tablica 1.2.", "Slika 1 pokazuje.", "U tablici 2, 1 grad nema podataka.", "Tablica 1. Gradovi po broju stanovnika"]) {
    expect(said("table", para(text), table), text).toEqual([]);
  }
  expect(said("table", heading("O tablici 1"), table)).toEqual([]);
});

it("answers null for a place that is neither a table nor a picture", () => {
  expect(figureMentions(docOf(para("Tekst."), table), 0)).toBeNull();
});

it("marks a mention that only points from within parentheses (ED-POB-175)", () => {
  const asides = (...nodes: ReturnType<typeof para>[]) => {
    const doc = docOf(...nodes);
    let pos = -1;
    doc.forEach((node, at) => { if (pos < 0 && node.type.name === "table") pos = at; });
    return figureMentions(doc, pos)!.map(({ aside }) => aside);
  };
  expect(asides(para("Rast je velik (vidi tablicu 1)."), table)).toEqual([true]);
  expect(asides(para("Rast je velik (", ref(table.attrs[NODE_ID_ATTRIBUTE]), ")."), table)).toEqual([true]);
  expect(asides(para("Tablica 1 (n = 30) prikazuje rast."), table)).toEqual([false]);
  expect(asides(para("a) tablica 1 pokazuje rast, (tablica 1)."), table)).toEqual([false, true]);
});

it("reads a typed \"tablica A1\" as the appendix's table, never as table 1", () => {
  const v5 = getSchema(createEditorExtensionsV5());
  const appendix = v5.nodes.heading!.create({ level: 1, appendix: true }, v5.text("Anketa"));
  const inV5 = (node: ReturnType<typeof para>) => v5.nodeFromJSON(node.toJSON());
  const doc = v5.topNodeType.create(whole.attrs, [heading("Uvod"), para("Vidi tablica A1 i tablica 1."), table].map(inV5).concat(appendix, inV5(table)));
  const at = (index: number) => { let pos = 0; for (let i = 0; i < index; i++) pos += doc.child(i).nodeSize; return pos; };
  const found = (pos: number) => figureMentions(doc, pos)!.map(({ from, to }) => doc.textBetween(from, to));
  expect(found(at(2))).toEqual(["tablica 1"]);
  expect(found(at(4))).toEqual(["tablica A1"]);
  expect(crossReferenceTargets(doc).map((t) => t.text).filter((t) => /tablic/i.test(t))).toEqual(["Tablica 1", "Tablica A1"]);
});
