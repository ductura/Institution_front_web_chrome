// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { afterEach, expect, it } from "vitest";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { tiptapToCanonicalV5 } from "../../../../../editor-core/src/editor/interop-v4";
import { derivePageFormat } from "@/components/editor/pages/page-format";
import type { FacultyRule, RulesRead } from "../format-check/format-rules-port";
import { pageChecks, formatActions, applyFormatAction } from "./format-actions";
import { lektaCheck } from "./lekta-check";

const rule: FacultyRule = { ruleId: "demo--justify", label: "Obostrano", value: true, category: "format", status: "verified" };
const read = (rules: FacultyRule[] = [rule]): RulesRead => ({
  kind: "ready",
  rules: { wordMin: null, wordMax: null, minSources: 0, requiredSections: ["Uvod"], citationStyle: "fpzg",
    font: "Arial", size: 12, spacing: 1.5 },
  faculty: { profileId: "demo", packageVersion: "1.0.0", citationStyle: "fpzg", rules },
});
const paragraph = (text: string, attrs = {}) => ({ type: "paragraph", attrs, content: [{ type: "text", text, marks: [{ type: "italic" }] }] });
let editor: Editor;
function open(content: ReturnType<typeof paragraph>[], v5 = true) {
  editor = new Editor({ element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS,
    extensions: v5 ? createEditorExtensionsV5() : createEditorExtensionsV4(),
    content: { type: "doc", content: content.map((node, i) => ({ ...node, attrs: {
      ...node.attrs, nodeId: `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa${i}`,
    } })) } });
  return editor.state.doc;
}
afterEach(() => editor?.destroy());

it("promotes a uniquely matched title, preserving its id and marks, with one Undo", () => {
  const doc = open([paragraph("1. UVOD"), paragraph("Tijelo")], false);
  const check = lektaCheck(doc, read());
  expect(check.fixes.map((f) => f.kind)).toEqual(["heading"]);
  expect(applyFormatAction(editor, doc, read(), check.fixes[0]!)).toBe(true);
  const changed = editor.state.doc.child(0);
  expect(changed.attrs.nodeId).toBe(doc.child(0).attrs.nodeId);
  expect(changed.content.eq(doc.child(0).content)).toBe(true);
  expect(changed.attrs.level).toBe(2);
  expect(lektaCheck(editor.state.doc, read()).lines.find((l) => l.id === "sections")?.state).toBe("u redu");
  expect(editor.commands.undo()).toBe(true);
  expect(editor.state.doc.eq(doc)).toBe(true);
});

it("does not promote ambiguous, formatted or partial matches", () => {
  const doc = open([paragraph("Uvod"), paragraph("Uvod"), paragraph("Uvod u temu")]);
  expect(formatActions(doc, read())).toEqual([]);
  editor.commands.deleteRange({ from: 0, to: doc.child(0).nodeSize });
  editor.view.dispatch(editor.state.tr.setNodeMarkup(0, undefined, { ...editor.state.doc.child(0).attrs, indent: 2 }));
  expect(formatActions(editor.state.doc, read())).toEqual([]);
});

it("only corrects one explicit right or centre alignment and preserves v5 data", () => {
  const doc = open([paragraph("Obično"), paragraph("Tekst", { align: "center", indent: 2 }), paragraph("Zadnji", { align: "right" })]);
  const suggestions = formatActions(doc, read());
  expect(suggestions.map((f) => f.block)).toEqual([2, 3]);
  expect(applyFormatAction(editor, doc, read(), suggestions[0]!)).toBe(true);
  expect(editor.state.doc.child(1).attrs).toMatchObject({ indent: 2, align: "justify" });
  expect(editor.state.doc.child(2).eq(doc.child(2))).toBe(true);
  expect(tiptapToCanonicalV5(editor.getJSON()).ok).toBe(true);
  expect(applyFormatAction(editor, doc, read(), suggestions[1]!)).toBe(false);
  expect(editor.commands.undo()).toBe(true);
  expect(editor.state.doc.eq(doc)).toBe(true);
});

it("rejects locked works, unavailable rules and unconfirmed or unrelated profiles", () => {
  const doc = open([paragraph("Tekst", { align: "right" })]);
  const fix = formatActions(doc, read())[0]!;
  for (const settings of [null, read([{ ...rule, status: "unverified" }]), read([{ ...rule, value: false }]),
    read([{ ...rule, ruleId: "second--justify" }])]) {
    expect(applyFormatAction(editor, doc, settings, fix)).toBe(false);
  }
  editor.setEditable(false);
  expect(applyFormatAction(editor, doc, read(), fix)).toBe(false);
  expect(editor.state.doc.eq(doc)).toBe(true);
});

it("checks actual page settings and excludes missing or unconfirmed margins", () => {
  const format = derivePageFormat({ spacing: 2, font: "Arial", size: 12 });
  const margins = { ...rule, ruleId: "demo--margins", value: { top: 2, left: 3, right: 2, bottom: 2 } };
  expect(pageChecks(format, null)).toEqual([]);
  expect(pageChecks(format, read([{ ...margins, status: "unverified" }]))).toHaveLength(3);
  const rows = pageChecks(format, read([margins]));
  expect(rows.filter((item) => item.required !== item.actual).map((item) => item.label)).toEqual(["Prored", "Margine"]);
});

it("accepts a permitted alternative typeface and never infers footer position from the start rule", () => {
  const assignment = read([{ ...rule, ruleId: "demo--page-number-start-at-intro" }]);
  if (assignment.kind !== "ready") throw new Error();
  const format = derivePageFormat({ font: "Georgia", size: 12, spacing: 1.5, facts: ["Brojevi dolje desno od Uvoda"] });
  const rows = pageChecks(format, { ...assignment, rules: { ...assignment.rules, font: "Arial ili Georgia" } });
  expect(rows).toHaveLength(4);
  expect(rows.every((item) => item.required === item.actual)).toBe(true);
});

it("leaves an existing title and the bibliography alone", () => {
  const doc = open([paragraph("Uvod"), paragraph("Uvod"), paragraph("Literatura"), paragraph("Izvor", { align: "right" })]);
  const tr = editor.state.tr;
  for (const pos of [0, doc.child(0).nodeSize + doc.child(1).nodeSize]) {
    tr.setNodeMarkup(pos, editor.schema.nodes.heading, { level: 2, nodeId: doc.nodeAt(pos)!.attrs.nodeId });
  }
  editor.view.dispatch(tr);
  expect(formatActions(editor.state.doc, read())).toEqual([]);
});
