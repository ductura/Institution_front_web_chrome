import { getSchema } from "@tiptap/core";
import { expect, it } from "vitest";

import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { groupsOf } from "../rules/requirements-check/model";
import { coreDocOf } from "./from-editor";
import { runCore } from "./report";

const schema = getSchema(createEditorExtensionsV4());
const rules = { wordMin: null, wordMax: null, requiredSections: [] };
const table = (attrs: Record<string, unknown> = {}) => ({ type: "table", attrs: { rows: [["a"]], header: true, stripes: false, landscape: false, ...attrs } });
const image = (attrs: Record<string, unknown> = {}) => ({ type: "image", attrs: { widthPercent: 100, align: "center", landscape: false, ...attrs } });
const paragraph = (t: string) => ({ type: "paragraph", content: [{ type: "text", text: t }] });
const reportOf = (content: unknown[]) => runCore(coreDocOf(schema.nodeFromJSON({ type: "doc", attrs: { sources: [] }, content })), rules);
const missing = (content: unknown[]) => reportOf(content).findings.filter((f) => f.id === "origin-missing");

it("reminds about each table and picture without a declared source, and counts it nowhere", () => {
  const report = reportOf([table(), image(), table({ source: "ogledni izvor" })]);
  const found = report.findings.filter((f) => f.id === "origin-missing");
  expect(found.map((f) => [f.values.kind, f.values.n, f.block, f.status])).toEqual([["table", 1, 0, "info"], ["figure", 1, 1, "info"]]);
  expect(report.deviations).toBe(0);
  expect(report.findings.map((f) => f.id)).not.toContain("elements-none");
  const lines = groupsOf(report).find((g) => g.area === "elements")?.lines.map((l) => l.text) ?? [];
  expect(lines).toContain("Tablica 1: podrijetlo nije upisano. U polju „Izvor” navedite odakle je, i kad je Vaša.");
  expect(lines).toContain("Slika 1: podrijetlo nije upisano. U polju „Izvor” navedite odakle je, i kad je Vaša.");
});

it("accepts a source in the field, in the title or in a line under the element", () => {
  expect(missing([table({ source: "vlastiti izračun" })])).toEqual([]);
  expect(missing([image({ title: "Ogledna slika. Izvor: vlastita" })])).toEqual([]);
  expect(missing([table(), paragraph("Izvor: ogledni skup podataka")])).toEqual([]);
});

it("does not accept an empty source line", () => {
  expect(missing([table(), paragraph("Izvor:")])).toHaveLength(1);
});
