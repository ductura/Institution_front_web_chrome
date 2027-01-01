import { describe, expect, it } from "vitest";

import { canonicalToTiptapV5 } from "@/editor/interop-v4";
import { atomChanges, insertedDisplay } from "./inserted-content";
import { lookKinds } from "./kinds";

const paragraph = (nodeId: string, ...content: object[]) => ({ type: "paragraph", attrs: { nodeId }, content });
const image = (nodeId: string | null, attrs: object = {}) => ({ type: "image", attrs: { nodeId, attachmentSha256: "a".repeat(64), title: "Slika 1", source: "Izvor: autor", ...attrs } });
const formula = (nodeId: string, tex: string) => ({ type: "formula", attrs: { nodeId, tex } });
const inline = (tex: string) => ({ type: "inlineFormula", attrs: { tex } });
const doc = (...content: object[]) => ({ type: "doc", content });
const kept = paragraph("p1", { type: "text", text: "Tekst" });
const acts = (before: unknown, after: unknown) => atomChanges(before, after).map(({ atom, action }) => [atom.type, action, atom.block]);

describe("atomChanges", () => {
  it("names a picture and a formula put in, taken out and replaced", () => {
    expect(acts(doc(kept), doc(kept, image("i1")))).toEqual([["image", "added", "i1"]]);
    expect(acts(doc(kept, formula("f1", "x")), doc(kept))).toEqual([["formula", "removed", "f1"]]);
    expect(acts(doc(formula("f1", "x")), doc(formula("f1", "y")))).toEqual([["formula", "changed", "f1"]]);
    expect(acts(doc(image("i1")), doc(image("i1", { attachmentSha256: "b".repeat(64) })))).toEqual([["image", "changed", "i1"]]);
    expect(acts(doc(kept), doc(paragraph("p1", inline("x^2"))))).toEqual([["formula", "added", "p1"]]);
  });

  it("leaves a moved picture, a new identifier, a caption and other blocks as they were", () => {
    expect(acts(doc(kept, image("i1")), doc(image("i1"), kept))).toEqual([]);
    expect(acts(doc(image(null)), doc(image("i1")))).toEqual([]);
    expect(acts(doc(image("i1")), doc(image("i1", { title: "Novi naslov" })))).toEqual([]);
    expect(acts(doc(paragraph("p1", inline("x"))), doc(paragraph("p1", { type: "text", text: "a" }, inline("x"))))).toEqual([]);
    expect(acts(doc(kept), doc(kept, paragraph("p2")))).toEqual([]);
  });
});

describe("insertedDisplay", () => {
  const documents = [doc(kept), doc(kept, image("i1")), doc(kept, image("i1"), formula("f1", "E=mc^2"))];
  const player = { documentBefore: (n: number) => documents[n - 1] as never, documentAt: (n: number) => documents[n] as never };
  const change = (index: number) => ({ index, source: "paste" as const, kind: "insert" as const, blockIds: [], segment: 0 });

  it("labels the change with what was recorded and gives it the kind of its own", () => {
    const changes = [change(1), change(2)];
    const texts = insertedDisplay(player, changes, new Map());
    expect(texts.get(1)?.marked).toMatchObject({ id: "i1", label: "Dodana slika", insert: [{ name: "Naslov", value: "Slika 1" }, { name: "Izvor", value: "autor" }] });
    expect(texts.get(2)?.marked).toMatchObject({ label: "Dodana formula", insert: [{ name: "LaTeX", value: "E=mc^2" }] });
    expect([...lookKinds(changes, texts).values()]).toEqual(["insert", "insert"]);
  });

  it("names a picture that carries its table a chart", () => {
    const after = doc(kept, image("c1", { chartSource: { tableId: "t1", kind: "bar", tableSha256: "0".repeat(64) } }));
    const chart = { documentBefore: () => doc(kept) as never, documentAt: () => after as never };
    expect(insertedDisplay(chart, [change(1)], new Map()).get(1)?.marked).toMatchObject({ label: "Dodan grafikon" });
  });

  it("keeps a change with words, a format and a named change as they are", () => {
    const texts = new Map([[1, { removed: "", inserted: "riječ" }]]);
    expect(insertedDisplay(player, [change(1)], texts)).toBe(texts);
    const none = new Map();
    expect(insertedDisplay(player, [{ ...change(1), kind: "format" as const }, { ...change(2), studio: "continuation" as const }], none)).toBe(none);
  });
});

it("reads the identifiers and values of a document in the editor's own form", () => {
  const [p, i, f] = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "33333333-3333-4333-8333-333333333333"];
  const text = { type: "paragraph", id: p, children: [] };
  const picture = { type: "image", id: i, attachmentId: "44444444-4444-4444-8444-444444444444", attachmentSha256: "a".repeat(64), title: "Graf 1", widthPercent: 100, align: "center", landscape: false };
  const nodes = (...list: object[]) => canonicalToTiptapV5({ schemaVersion: 5, sources: [], nodes: list } as never);
  expect(atomChanges(nodes(text), nodes(text, picture, { type: "formula", id: f, tex: "x" })).map(({ atom, action }) => [atom.id, action, atom.attrs.title ?? atom.attrs.tex]))
    .toEqual([[i, "added", "Graf 1"], [f, "added", "x"]]);
});
