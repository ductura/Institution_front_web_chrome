// ED-POB-177: the original can be in the library without having been read or cited.
import { getSchema } from "@tiptap/core";
import { expect, it, vi } from "vitest";

import { createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { footnoteList } from "../bibliography/student/footnote-list";
import { sheetEntries, styledLiterature } from "../bibliography/student/styled-entries";
import { citationStyleOf, FOOTNOTE_STYLE_ID, footnoteStyle, SERVER_STYLE_IDS } from "../citation-styles/catalog";
import { citationLabels } from "./citation-labels";

const read = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const original = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const book = (id: string, family: string, year: number) => ({
  id, type: "book", authors: [{ kind: "person", family, given: "Ana" }], year,
  title: `Ogledni naslov ${family}`, place: "Zagreb", publisher: "Ogled",
});
const schema = getSchema(createEditorExtensionsV5());
const manuscript = (via: string | null) => schema.nodeFromJSON({
  type: "doc", attrs: { sources: [book(original, "Horvat", 1973), book(read, "Kovač", 2020)] },
  content: [{
    type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" },
    content: [{ type: "citation", attrs: { sourceId: read, locator: "47", via } }],
  }],
});

it.each(SERVER_STYLE_IDS)("keeps the original in the %s citation and only the read book in the bibliography", (id) => {
  const notes = id === FOOTNOTE_STYLE_ID;
  const style = notes ? footnoteStyle() : citationStyleOf(id)!;
  const doc = manuscript("Horvat, 1973");
  const json = doc.toJSON();
  const result = styledLiterature(json, style);
  expect(result.entries.map(entry => entry.sourceId)).toEqual([read]);
  expect(result.entries[0]!.text).toContain("Kovač");
  expect(result.entries[0]!.text).not.toContain("Horvat");
  expect(sheetEntries(json, style, result).find(entry => entry.sourceId === original)?.uncited).toBe(true);

  const label = citationLabels(doc, style, notes)[0]!.text;
  if (notes) {
    expect(label).toBe("1");
    // vmForks exposes Node's structuredClone. Projection requires same-realm plain JSON objects.
    vi.stubGlobal("structuredClone", (value: unknown) => value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
    try {
      const list = footnoteList(json, style);
      expect(list.kind).toBe("notes");
      if (list.kind === "notes") expect(list.notes[0]?.text).toMatch(/^Horvat, 1973, cit\. prema: .*Kovač.*47/);
    } finally {
      vi.unstubAllGlobals();
    }
  } else {
    const direct = citationLabels(manuscript(null), style)[0]!.text;
    expect(label).toContain("Horvat, 1973, cit. prema ");
    expect(label.replace("Horvat, 1973, cit. prema ", "")).toBe(direct);
    expect(result.citations[0]!.text).toBe(label);
  }
});
