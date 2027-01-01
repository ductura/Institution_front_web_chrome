// @vitest-environment jsdom
// ED-FAK-05: a record of any type from the account goes into a v5 work, is cited there and exported. Invented texts only.
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { citationRange, insertCitation } from "@/components/editor/citations/citation-document";
import { createEditorExtensionsV5 } from "@/editor";
import { MAX_DOCUMENT_SOURCES, SOURCE_TYPES_V5 } from "../../../../../editor-core/src/document/document/schema.ts";
import { tiptapToCanonicalV5 } from "../../../../../editor-core/src/editor/interop-v4.ts";
import { citer } from "../export/local-model";
import { basicDocumentV5 } from "../sources-mention/basic-references-v5";
import { addRecordToWork } from "./record-to-work";

let editor: Editor | undefined;
afterEach(() => { editor?.destroy(); editor = undefined; });

const work = () => (editor = new Editor({
  extensions: createEditorExtensionsV5(),
  content: "<p>Ogledna rečenica.</p>",
}));
const id = "11111111-1111-4111-8111-111111111111";
const held = () => editor!.state.doc.attrs.sources as unknown[] | null;

describe("account record in the work", () => {
  it.each(SOURCE_TYPES_V5)("stores, cites and exports a %s", (type) => {
    const record = { id, type, title: `Ogledni zapis ${type}` };
    expect(addRecordToWork(work(), record)).toBe("added");
    expect(held()).toEqual([record]);
    editor!.commands.setTextSelection(editor!.state.doc.content.size - 1);
    const tr = insertCitation(editor!.state, citationRange(editor!.state)!, id, "", "");
    editor!.view.dispatch(tr!);

    const canonical = tiptapToCanonicalV5(editor!.getJSON());
    expect(canonical.ok).toBe(true);
    if (!canonical.ok) return;
    expect(basicDocumentV5(canonical.doc, false)!.literature.join("\n")).toContain(record.title);
    const exported = citer(canonical.doc, { inText: () => "", entry: () => "" } as never);
    const block = canonical.doc.nodes[0] as unknown as { children: never[] };
    expect([...exported.inBlock(block.children).values()]).toHaveLength(1);
  });

  it("adds a record once and refuses what a work cannot hold", () => {
    const sheet = work();
    expect(addRecordToWork(sheet, { id, type: "thesis", title: "Ogledni rad" } as never)).toBe("added");
    expect(addRecordToWork(sheet, { id, type: "thesis", title: "Drugi naslov" } as never)).toBe("there");
    expect(addRecordToWork(sheet, { id: "22222222-2222-4222-8222-222222222222", type: "thesis" } as never)).toBe("invalid");
    sheet.setEditable(false);
    expect(addRecordToWork(sheet, { id: "33333333-3333-4333-8333-333333333333" })).toBe("locked");
    expect(held()).toHaveLength(1);
  });

  it("stops at the most sources a work holds", () => {
    const sheet = work();
    sheet.view.dispatch(sheet.state.tr.setDocAttribute("sources", Array.from({ length: MAX_DOCUMENT_SOURCES }, (_, i) => ({ id: `s-${i}` }))));
    expect(addRecordToWork(sheet, { id })).toBe("limit");
  });
});
