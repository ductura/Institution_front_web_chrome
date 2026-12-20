import { getSchema } from "@tiptap/core";
import { expect, it } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";
import { coreDocOf } from "./from-editor";
import { runCore } from "./report";

const schema = getSchema(createEditorExtensionsV2());
const id = "00000000-0000-4000-8000-000000000001";
const text = (t: string) => ({ type: "text", text: t });
const documentOf = (content: unknown[]) => schema.nodeFromJSON({ type: "doc", attrs: { sources: [] }, content });

it("reads headings with their level, paragraphs, lists and quotes from the editor's document, in order", () => {
  const doc = documentOf([
    { type: "heading", attrs: { level: 1 }, content: [text("1. Uvod")] },
    { type: "paragraph", content: [text("Prvi odlomak "), { type: "citation", attrs: { sourceId: id } }, text(" nastavlja.")] },
    { type: "heading", attrs: { level: 3 }, content: [text("Duboko")] },
    { type: "bulletItem", content: [text("stavka")] },
    { type: "quote", content: [text("navod")] },
    { type: "paragraph" },
  ]);
  const core = coreDocOf(doc);
  expect(core.blocks.map((b) => [b.index, b.kind, b.level ?? null])).toEqual([[0, "heading", 1], [1, "paragraph", null], [2, "heading", 3], [3, "list", null], [4, "quote", null], [5, "paragraph", null]]);
  expect(core.blocks[1]?.text).toBe("Prvi odlomak nastavlja.");
  expect(core.blocks[5]?.text).toBe("");
});

it("checks the live document: a skipped level, a missing part and a short body are deviations", () => {
  const doc = documentOf([
    { type: "heading", attrs: { level: 1 }, content: [text("Uvod")] },
    { type: "heading", attrs: { level: 3 }, content: [text("Preskočeno")] },
    { type: "paragraph", content: [text("Kratak tekst.")] },
  ]);
  const report = runCore(coreDocOf(doc), { wordMin: 50, wordMax: null, requiredSections: ["Uvod", "Zaključak"] });
  expect(report.findings.filter((f) => f.status === "deviation").map((f) => f.id)).toEqual(expect.arrayContaining(["skipped-level", "sections-missing", "scope-short"]));
  expect(report.findings.find((f) => f.id === "skipped-level")?.block).toBe(1);
});

it("collects the citations and the work's sources of the editor's document", async () => {
  const { createEditorExtensionsV4 } = await import("../../../../../editor-core/src/editor/schema");
  const v4 = getSchema(createEditorExtensionsV4());
  const doc = v4.nodeFromJSON({
    type: "doc",
    attrs: { sources: [{ id, title: "Ogledni naslov", year: 2020 }, { id: "nije-uuid" }] },
    content: [
      { type: "paragraph", content: [text("Navod "), { type: "citation", attrs: { sourceId: id } }, text(" i dalje.")] },
    ],
  });
  const core = coreDocOf(doc);
  expect(core.citations).toEqual([{ block: 0, sourceId: id }]);
  expect(core.sources).toEqual([{ id, label: "Ogledni naslov (2020)" }]);
  expect(runCore(core, { wordMin: null, wordMax: null, requiredSections: [] }).findings.filter((f) => f.area === "references").map((f) => f.id)).toEqual(["references-ok"]);
});

it("collects the footnotes in order and the legal check reads them (LM-D11-WEB)", async () => {
  const { createEditorExtensionsV4 } = await import("../../../../../editor-core/src/editor/schema");
  const v4 = getSchema(createEditorExtensionsV4());
  const note = (t: string) => ({ type: "footnote", attrs: { text: t } });
  const doc = v4.nodeFromJSON({
    type: "doc",
    attrs: { sources: [] },
    content: [{ type: "paragraph", content: [text("Tvrdnja"), note("Ogledni, A., Ogledni naslov, Zagreb 2020, str. 3."), text(" i druga"), note("Ibid., str. 4."), text(" i treća"), note("Ibid., str. 5.")] }],
  });
  const core = coreDocOf(doc);
  expect(core.footnotes?.map((f) => f.id)).toEqual([1, 2, 3]);
  expect(core.footnotes?.[1]?.text).toBe("Ibid., str. 4.");
  const legal = runCore(core, { wordMin: null, wordMax: null, requiredSections: [] }).findings.filter((f) => f.area === "legal");
  expect(legal.map((f) => f.id)).toEqual(["legal-ok"]);
});
