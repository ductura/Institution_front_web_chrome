// ED-CIJELI (C-45): the in-text label of a citation, with and without "cit. prema"; every value is invented.
import { getSchema } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { createEditorExtensionsV3 } from "../../../../../editor-core/src/editor/schema";
import { citationStyleOf, DEFAULT_STYLE_ID } from "../citation-styles/catalog";
import { citationLabels } from "./citation-labels";

const schema = getSchema(createEditorExtensionsV3());
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const book = (id: string, name: string, year: number) => ({ id, type: "book", authors: [{ kind: "organization", name }], year, title: `Izmišljeni naslov ${name}`, place: "Izmišljeni grad", publisher: "Izmišljeni nakladnik" });
const doc = (cites: Record<string, unknown>[]) => schema.nodeFromJSON({ type: "doc", attrs: { sources: [book(A, "Alfa", 2020), book(B, "Beta", 1973)] }, content: [
  { type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" }, content: cites.flatMap((c) => [{ type: "citation", attrs: c }, { type: "text", text: " x" }]) },
] });
const style = citationStyleOf(DEFAULT_STYLE_ID)!;

describe("citationLabels", () => {
  it("draws the plain citation and puts 'cit. prema' inside the brackets", () => {
    const labels = citationLabels(doc([{ sourceId: A, locator: null }, { sourceId: A, locator: null, via: "Beta, 1973" }]), style);
    expect(labels).toHaveLength(2);
    expect(labels[0]!.text).toMatch(/^\(.*Alfa.*2020.*\)$/);
    expect(labels[1]!.text).toContain("cit. prema");
    expect(labels[1]!.text.startsWith("(Beta, 1973, cit. prema")).toBe(true);
  });
  it("in the footnote system numbers citations and plain footnotes together, missing sources included (C-63)", () => {
    const d = schema.nodeFromJSON({ type: "doc", attrs: { sources: [book(A, "Alfa", 2020)] }, content: [
      { type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" }, content: [
        { type: "citation", attrs: { sourceId: A, locator: null } }, { type: "text", text: " x" },
        { type: "footnote", attrs: { text: "Izmišljena bilješka" } },
        { type: "citation", attrs: { sourceId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", locator: null } },
      ] },
    ] });
    const labels = citationLabels(d, style, true);
    expect(labels.map((l) => l.text)).toEqual(["1", "3"]);
    expect(labels.every((l) => !l.missing)).toBe(true);
  });
  it("marks a citation of an unknown source as missing and a document without citations has no labels", () => {
    const labels = citationLabels(doc([{ sourceId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", locator: null }]), style);
    expect(labels[0]).toMatchObject({ missing: true, text: "(izvor nije u popisu)" });
    expect(citationLabels(doc([]), style)).toEqual([]);
  });
  it("joins touching citations into one bracket, and leaves separated or missing ones alone (B39, jn/jp)", () => {
    const touching = schema.nodeFromJSON({ type: "doc", attrs: { sources: [book(A, "Alfa", 2020), book(B, "Beta", 1973)] }, content: [
      { type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" }, content: [
        { type: "citation", attrs: { sourceId: A, locator: null } }, { type: "citation", attrs: { sourceId: B, locator: null } },
        { type: "text", text: " x" }, { type: "citation", attrs: { sourceId: A, locator: null } },
      ] },
    ] });
    const labels = citationLabels(touching, style);
    expect(labels[0]!.text).toMatch(/^\(.*Alfa.*2020$/);
    expect(labels[1]!.text).toMatch(/^; .*Beta.*1973\)$/);
    expect(labels[2]!.text).toMatch(/^\(.*Alfa.*2020\)$/);
    const missing = citationLabels(schema.nodeFromJSON({ type: "doc", attrs: { sources: [book(A, "Alfa", 2020)] }, content: [
      { type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" }, content: [
        { type: "citation", attrs: { sourceId: A, locator: null } }, { type: "citation", attrs: { sourceId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", locator: null } },
      ] },
    ] }), style);
    expect(missing.map((l) => l.text.startsWith("(") && l.text.endsWith(")"))).toEqual([true, true]);
  });
  it("joins a run of three touching citations into one bracket", () => {
    const d = schema.nodeFromJSON({ type: "doc", attrs: { sources: [book(A, "Alfa", 2020), book(B, "Beta", 1973)] }, content: [
      { type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" }, content: [
        { type: "citation", attrs: { sourceId: A, locator: null } },
        { type: "citation", attrs: { sourceId: B, locator: null } },
        { type: "citation", attrs: { sourceId: A, locator: "12" } },
        { type: "text", text: " x" },
      ] },
    ] });
    const text = citationLabels(d, style).map((l) => l.text).join("");
    expect(text.startsWith("(")).toBe(true);
    expect(text.endsWith(")")).toBe(true);
    expect(text.match(/[()]/g)).toEqual(["(", ")"]);
    expect(text.split("; ")).toHaveLength(3);
  });});
