// @vitest-environment jsdom
import { expect, it } from "vitest";
import { citationStyleOf } from "../../../editor/citation-styles/catalog";
import { canonicalToTiptapV5, tiptapToCanonicalV5 } from "../../../../../../editor-core/src/editor/interop-v4";
import { styledLiterature } from "../../../editor/bibliography/student/styled-entries";
import { footnoteList } from "../../../editor/bibliography/student/footnote-list";
import { getSchema } from "@tiptap/core";
import { createEditorExtensionsV5 } from "../../../../../../editor-core/src/editor/schema";
import { citationLabels, copySerializer } from "../../../editor/sources-mention/citation-labels";
import { citer } from "../../../editor/export/local-model";
import { buildLatexOf, downloadLatexPackage, texCitationsOf } from "../../../editor/stem/latex-export-menu";
import { referencesOf } from "./references";

const first = "22222222-2222-4222-8222-000000000001";
const second = "22222222-2222-4222-8222-000000000002";
const grouped = { type: "citation", sourceId: first, locator: "5", locatorKind: "article",
  prefix: "vidi", suffix: "i dalje", suppressAuthor: true,
  also: [{ sourceId: second, locatorKind: "chapter", locator: "3", via: "Ogledni rad" },
    { sourceId: first, locator: "12–14" }] };
const sources = [
  { id: first, type: "book", title: "Ogledna knjiga", authors: [{ kind: "person", family: "Test", given: "Ana" }],
    year: 2020, place: "Zagreb", publisher: "Naklada", doi: "10.1234/ogled" },
  { id: second, type: "web", title: "Ogledna mrežna stranica" },
];
const work = (children: object[]) => ({ schemaVersion: 5, sources,
  nodes: [{ id: "11111111-1111-4111-8111-000000000001", type: "paragraph", children }] });
for (const styleId of ["apa", "ieee"]) {
  const style = citationStyleOf(styleId)!;
  it("keeps all locators in order when " + styleId + " cannot express this source", () => {
    const refs = referencesOf(work([grouped]) as never, { style, footnotes: false });
    expect(refs.basic).toBe(true);
    const line = refs.citations.get(grouped as never)!;
    expect(line).toMatch(/^vidi \[1\] Ogledna knjiga 2020 čl\. 5 i dalje; Ogledni rad, cit\. prema \[2\] .*pogl\. 3; \[1\] Test, Ana .*str\. 12–14$/);
    expect(refs.literature).toHaveLength(2);
    expect(refs.literature[0]).toContain("10.1234/ogled");
    expect(refs.literature[1]).toContain("nepotpun izvor");
  });
  it("keeps a title-only source inside a note and reports a missing reference for " + styleId, () => {
    const note = { type: "footnote", text: "", content: [{ type: "citation", sourceId: second }] };
    const missing = { type: "citation", sourceId: "22222222-2222-4222-8222-000000000003" };
    const refs = referencesOf(work([note, missing]) as never, { style, footnotes: true });
    expect(refs.footnotes).toEqual(["[1] Ogledna mrežna stranica", "(izvor nije u popisu)"]);
    expect(refs.footnoteNumbers.get(missing as never)).toBe(2);
    expect(refs.literature).toHaveLength(1);
  });
}

it("uses the same fallback for the student and the submitted document", () => {
  const doc = work([grouped]);
  const style = citationStyleOf("ieee")!;
  const json = canonicalToTiptapV5(doc as never);
  const checked = tiptapToCanonicalV5(json);
  if (!checked.ok) throw new Error(JSON.stringify(checked.errors));
  const teacher = referencesOf(doc as never, { style, footnotes: false });
  const result = styledLiterature(json as never, style);
  expect(result.entries.map(entry => entry.text)).toEqual(teacher.literature);
  expect(result.citations.map(entry => entry.text)).toEqual([...teacher.citations.values()]);
  expect(footnoteList(json, style)).toMatchObject({ kind: "notes", notes: [{ text: result.citations[0]!.text }] });
});

it("keeps a note out of body indexing and copies distinct groups with one primary source", () => {
  const style = citationStyleOf("apa")!;
  const note = { type: "footnote", text: "Vidi", content: [
    { type: "text", text: "Vidi", marks: [] }, { type: "citation", sourceId: second },
  ] };
  const last = { ...grouped, also: [{ sourceId: second, locator: "44" }] };
  const schema = getSchema(createEditorExtensionsV5());
  const doc = schema.nodeFromJSON(canonicalToTiptapV5(work([note, grouped, last]) as never));
  const labels = citationLabels(doc, style);
  expect(labels).toHaveLength(2);
  expect(labels[0]!.text).toContain("12–14");
  expect(labels[1]!.text).toContain("str. 44");
  const serializer = copySerializer(schema, () => style, () => doc);
  const copied = labels.map(({ pos }) => serializer.serializeNode(doc.nodeAt(pos)!).textContent);
  expect(copied).toEqual(labels.map(label => label.text));
});

it("retains the extended labels for local documents and refuses a lossy TeX package", async () => {
  const doc = work([grouped]);
  const style = citationStyleOf("apa")!;
  const labels = citer(doc as never, texCitationsOf(style, doc.sources as never));
  expect(labels.inBlock([grouped] as never).get(grouped as never)).toContain("str. 12–14");
  expect(labels.entries()).toEqual(referencesOf(doc as never).literature);
  const editor = { schema: { nodes: { formula: {}, codeBlock: {} } }, getJSON: () => canonicalToTiptapV5(doc as never) };
  expect(buildLatexOf(editor as never, 5, { kind: "ready", style })).toMatchObject({ ok: false, reason: expect.stringContaining("LaTeX") });
  const denied = async (): Promise<never> => { throw new Error("Unexpected read"); };
  expect(await downloadLatexPackage(editor as never, 5, { kind: "ready", style }, denied, "", denied))
    .toMatchObject({ ok: false, reason: expect.stringContaining("LaTeX") });
});
