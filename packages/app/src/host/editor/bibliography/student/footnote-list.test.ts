// ED-CIJELI (C-63): the notes list of the footnote system; every value is invented.
import { getSchema } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { createEditorExtensionsV3, createEditorExtensionsV4 } from "../../../../../../editor-core/src/editor/schema";
import { citationStyleOf, DEFAULT_STYLE_ID } from "../../citation-styles/catalog";
import { footnoteList } from "./footnote-list";

const schema = getSchema(createEditorExtensionsV3());
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const book = (id: string, family: string, year: number) => ({ id, type: "book", authors: [{ kind: "person", family, given: "A." }], year, title: `Izmišljeni naslov ${family}`, place: "Izmišljeni grad", publisher: "Izmišljeni nakladnik" });
const style = citationStyleOf(DEFAULT_STYLE_ID)!;
const json = (inline: unknown[]) => schema.nodeFromJSON({ type: "doc", attrs: { sources: [book(A, "Alfa", 2020), book(B, "Beta", 1973)] }, content: [
  { type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" }, content: inline },
] }).toJSON();
const cite = (sourceId: string, locator: string | null = null, via?: string) => ({ type: "citation", attrs: { sourceId, locator, ...(via ? { via } : {}) } });

describe("footnoteList", () => {
  it("gives the full note, then Ibid., then the short form, numbered over footnotes too", () => {
    const out = footnoteList(json([cite(A, "3"), cite(A, "4"), { type: "footnote", attrs: { text: "Izmišljena bilješka" } }, cite(A), cite(B)]), style);
    expect(out.kind).toBe("notes");
    if (out.kind !== "notes") return;
    expect(out.notes.map((n) => [n.number, n.kind])).toEqual([[1, "full"], [2, "ibid"], [3, "plain"], [4, "short"], [5, "full"]]);
    expect(out.notes[1]!.text).toBe("Ibid., str. 4.");
    expect(out.notes[3]!.text).toContain("nav. dj.");
  });
  // A v4 work holds blocks that the v3 projection does not know (a table); its notes must still be listed.
  it("lists the notes of a v4 work that has a table", () => {
    const schemaV4 = getSchema(createEditorExtensionsV4());
    const v4 = schemaV4.nodeFromJSON({ type: "doc", attrs: { sources: [book(A, "Alfa", 2020)], cover: null }, content: [
      { type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" }, content: [cite(A, "3"), { type: "footnote", attrs: { text: "Izmišljena bilješka" } }] },
      { type: "table", attrs: { nodeId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", rows: [["a", "b"], ["c", "d"]], header: false, stripes: false, landscape: false } },
    ] }).toJSON();
    const out = footnoteList(v4, style);
    expect(out.kind).toBe("notes");
    if (out.kind !== "notes") return;
    expect(out.notes.map((n) => [n.number, n.kind])).toEqual([[1, "full"], [2, "plain"]]);
  });
  it("puts the secondary source before cit. prema and says unavailable for no document", () => {
    const out = footnoteList(json([cite(A, null, "Beta, 1973")]), style);
    expect(out.kind === "notes" && out.notes[0]!.text.startsWith("Beta, 1973, cit. prema:")).toBe(true);
    expect(footnoteList(null, style)).toEqual({ kind: "unavailable" });
    expect(footnoteList({ type: "nonsense" }, style)).toEqual({ kind: "unavailable" });
  });
});
