import { getSchema } from "@tiptap/core";
import { expect, it } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";
import type { RulesRead } from "../format-check/format-rules-port";
import { lektaCheck } from "./lekta-check";

const schema = getSchema(createEditorExtensionsV2());
const id = "00000000-0000-4000-8000-000000000001";
const cite = { type: "citation", attrs: { sourceId: id } };
const documentOf = (title: string) => schema.nodeFromJSON({
  type: "doc", attrs: { sources: [{ id, title: "Primjer", type: "book" }] },
  content: [
    { type: "heading", content: [{ type: "text", text: title }] },
    { type: "paragraph", content: [{ type: "text", text: "Tekst [1]" }, cite, cite] },
  ],
});
const rules = (citationStyle: string): RulesRead => ({
  kind: "ready",
  rules: { wordMin: 5, wordMax: null, requiredSections: ["Uvod"], minSources: 2, citationStyle: "fpzg", font: null, size: null, spacing: null },
  faculty: { profileId: "primjer", packageVersion: "1.0.0", citationStyle, rules: [] },
});

it("checks the live headings, unique sources and incomplete fields without certifying the export", () => {
  const doc = documentOf("Sažetak");
  const check = lektaCheck(doc, rules("apa"));
  expect(check.lines.map((l) => l.id)).toEqual(["words", "sections"]);
  expect(check.lines.every((l) => l.state === "odstupa")).toBe(true);
  expect(check).toMatchObject({ minimum: 2, used: 1, sources: 1 });
  expect(check.incomplete[0]?.missing.length).toBeGreaterThan(0);
  const updated = lektaCheck(documentOf("2. Uvod"), rules("fpzg"));
  expect(updated.lines.find((l) => l.id === "sections")?.state).toBe("u redu");
  expect(updated.lines.find((l) => l.id === "citations")?.state).toBe("odstupa");
});

it("never labels an unavailable or pending rule as passed", () => {
  for (const read of [null, { kind: "unavailable" }] as const) {
    const check = lektaCheck(documentOf("Uvod"), read);
    expect(check.lines).toEqual([]);
    expect(check.used).toBe(1);
  }
});

it("locates the reported example in the body after an inline citation, skipping identical text elsewhere", () => {
  const line = (type: string, text: string) => ({ type, content: [{ type: "text", text }] });
  const doc = schema.nodeFromJSON({ type: "doc", content: [
    line("heading", "Literatura"), line("paragraph", "[1]"), line("heading", "Uvod"),
    { type: "paragraph", content: [cite, { type: "text", text: " Primjer [1] i [1]" }] },
  ] });
  const target = lektaCheck(doc, rules("fpzg")).citation;
  const from = doc.content.size - doc.lastChild!.nodeSize + 2 + " Primjer ".length;
  expect(target).toEqual({ from, to: from + 3 });
  expect(doc.textBetween(target!.from, target!.to)).toBe("[1]");
  expect(lektaCheck(doc, rules("apa")).citation).toBeNull();
  expect(lektaCheck(doc, null).citation).toBeNull();
});
