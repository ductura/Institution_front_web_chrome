// @vitest-environment node
import { Editor, type JSONContent } from "@tiptap/core";
import { EditorState } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";

import { findMatches, replaceEvery } from "../find-replace/find-replace-model";
import { chapterRange, matchInScope } from "./find-scope";

const id = (x: string) => ({ nodeId: `${x.repeat(8)}-0000-4000-8000-${x.repeat(12)}` });
const text = (s: string) => [{ type: "text", text: s }];

function documentOf(content: JSONContent[]) {
  return new Editor({
    element: null,
    extensions: createEditorExtensionsV2(),
    content: { type: "doc", content },
  }).state.doc;
}

function doc() {
  return documentOf([
    { type: "paragraph", attrs: id("a"), content: text("Uvod prije naslova.") },
    { type: "heading", attrs: { ...id("b"), level: 2 }, content: text("Prvo poglavlje") },
    { type: "paragraph", attrs: id("c"), content: text("Tekst prvog.") },
    { type: "heading", attrs: { ...id("d"), level: 3 }, content: text("Potpoglavlje") },
    { type: "paragraph", attrs: id("e"), content: text("Još prvog.") },
    { type: "heading", attrs: { ...id("f"), level: 2 }, content: text("Drugo poglavlje") },
    { type: "paragraph", attrs: id("g"), content: text("Tekst drugog.") },
  ]);
}

describe("chapterRange", () => {
  it("runs from the level 1-2 heading before the position to the next one", () => {
    const d = doc();
    const second = d.child(0).nodeSize + d.child(1).nodeSize + d.child(2).nodeSize; // start of the level 3 heading
    const range = chapterRange(d, second + 2);
    expect(range.from).toBe(d.child(0).nodeSize);
    expect(range.to).toBe(second + d.child(3).nodeSize + d.child(4).nodeSize);
  });
  it("starts at the beginning before the first heading and ends at the end in the last chapter", () => {
    const d = doc();
    expect(chapterRange(d, 2).from).toBe(0);
    expect(chapterRange(d, d.content.size - 2).to).toBe(d.content.size);
  });
});

describe("the scope of a search", () => {
  it("keeps only headings, or only text that is bold or italic throughout (ED-POB-134)", () => {
    const marked = (value: string, type: string) => ({ type: "text", text: value, marks: [{ type }] });
    const d = documentOf([
      { type: "heading", attrs: { ...id("a"), level: 2 }, content: text("Rad") },
      { type: "paragraph", attrs: id("b"), content: [...text("Rad "), marked("rad", "bold"), ...text(" ra"), marked("d", "bold"), ...text(" "), marked("rad", "italic")] },
    ]);
    const all = findMatches(d, "rad", false)!.matches;
    expect(all).toHaveLength(5);
    const only = (scope: "heading" | "bold" | "italic") => findMatches(d, "rad", false, matchInScope(d, scope, 0, d.content.size))!.matches;
    expect(only("heading")).toEqual([all[0]]);
    expect(only("bold")).toEqual([all[2]]);
    expect(only("italic")).toEqual([all[4]]);
  });

  it("includes direct quotations in the text and source-quote blocks", () => {
    const d = documentOf([
      { type: "paragraph", attrs: id("a"), content: text("Veza izvan, „veza u navodu”, veza iza.") },
      { type: "quote", attrs: id("b"), content: text("Veza iz izvora.") },
    ]);
    const include = matchInScope(d, "quote", 0, d.content.size);
    const all = findMatches(d, "veza", false)!;
    const scoped = findMatches(d, "veza", false, include)!;
    expect(scoped.matches).toEqual([all.matches[1], all.matches[3]]);
    expect(findMatches(d, "navodu”, veza", false, include)!.matches).toEqual([]);
  });

  it.each(["„veza”", "„veza“", "“veza”", "»veza«", "«veza»", '"veza"'])("limits matches to the inside of %s", (quoted) => {
    const d = documentOf([{ type: "paragraph", attrs: id("a"), content: text(`😀 veza ${quoted} veza ${quoted} veza`) }]);
    const include = matchInScope(d, "quote", 0, d.content.size);
    const all = findMatches(d, "veza", false)!.matches;
    expect(all).toHaveLength(5);
    expect(findMatches(d, "veza", false, include)!.matches).toEqual([all[1], all[3]]);
    expect(findMatches(d, quoted, false, include)!.matches).toEqual([]);
  });

  it.each([
    ["„nedovršeno veza (“…veza”)", "„nedovršeno veza (“…nova”)"],
    ["»nedovršeno veza [«(veza)»]", "»nedovršeno veza [«(nova)»]"],
    ["„nedovršeno veza “(veza)”", "„nedovršeno veza “(nova)”"],
    ["»nedovršeno veza «…veza»", "»nedovršeno veza «…nova»"],
    ['"nedovršeno veza "(veza)"', '"nedovršeno veza "(nova)"'],
    ["»nedovršeno veza «veza»", "»nedovršeno veza «nova»"],
    ["«nedovršeno veza »veza«", "«nedovršeno veza »nova«"],
    ["„nedovršeno veza “veza”", "„nedovršeno veza “nova”"],
    ['"nedovršeno veza "veza"', '"nedovršeno veza "nova"'],
  ])("replaces only the complete inner quote in %s", (source, expected) => {
    const doc = documentOf([{ type: "paragraph", attrs: id("a"), content: text(source) }]);
    const result = findMatches(doc, "veza", false, matchInScope(doc, "quote", 0, doc.content.size))!;
    const outcome = replaceEvery(EditorState.create({ doc }), result, "nova");
    if (!outcome.ok) throw new Error(outcome.reason);
    expect(outcome.count).toBe(1);
    expect(outcome.tr.doc.textContent).toBe(expected);
  });

  it.each([["«", "»"], ["»", "«"], ['"', '"'], ["„", "“"]])(
    "keeps prose between spaced %s and %s quotations out of replace-all", (left, right) => {
      const phrase = (word: string) => `${left} prva ${word} ${right}, veza ${left} druga ${word} ${right}.`;
      const doc = documentOf([{ type: "paragraph", attrs: id("a"), content: text(phrase("veza")) }]);
      const result = findMatches(doc, "veza", false, matchInScope(doc, "quote", 0, doc.content.size))!;
      const outcome = replaceEvery(EditorState.create({ doc }), result, "nova");
      if (!outcome.ok) throw new Error(outcome.reason);
      expect(outcome.count).toBe(2);
      expect(outcome.tr.doc.textContent).toBe(phrase("nova"));
    },
  );

  it("does not treat two inch marks as a quotation", () => {
    const d = documentOf([{ type: "paragraph", attrs: id("a"), content: text('12" veza 15"') }]);
    expect(findMatches(d, "veza", false, matchInScope(d, "quote", 0, d.content.size))!.matches).toEqual([]);
  });

  it("does not extend an unfinished quotation into unrelated text or the next quote", () => {
    const d = documentOf([{ type: "paragraph", attrs: id("a"), content: text("„veza bez kraja, „veza” i „veza") }]);
    const include = matchInScope(d, "quote", 0, d.content.size);
    const all = findMatches(d, "veza", false)!.matches;
    expect(findMatches(d, "veza", false, include)!.matches).toEqual([all[1]]);
  });

  it("applies the limit after finding matches in the selected chapter", () => {
    const d = documentOf([
      { type: "heading", attrs: { ...id("a"), level: 2 }, content: text("Prvo poglavlje") },
      { type: "paragraph", attrs: id("b"), content: text("veza ".repeat(1_001)) },
      { type: "heading", attrs: { ...id("c"), level: 2 }, content: text("Drugo poglavlje") },
      { type: "paragraph", attrs: id("d"), content: text("Jedna veza u drugom poglavlju.") },
    ]);
    const range = chapterRange(d, d.content.size - 2);
    expect(findMatches(d, "veza", false)?.overLimit).toBe(true);
    const scoped = findMatches(d, "veza", false, matchInScope(d, "chap", range.from, range.to));
    expect(scoped).toMatchObject({ overLimit: false, matches: [{ blockId: id("d").nodeId }] });
  });
});
