// @vitest-environment jsdom
// R-48: an ordinary import is one event, apart from the program changes beside it.
// Its local kind is imported_file. Unconfirmed previews never bind a receipt.
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { originOfChange } from "@/components/editor/origin/origin-tracker";
import { revisionZeroDocumentV4 } from "@/domain/document/revision-zero";
import { asStudioImport, canonicalToTiptapV4, createEditorExtensionsV4, EvidenceRecorder, NO_OBSERVATION, recordWithSource, sourceOfChange } from "@/editor";

import { importTextContent } from "../import-text/import-text-content";
import { editorContent, notebookContent } from "./import-model";
import { insertImported } from "./insert-imported";

const TEXT = "Uvezeni ogledni odlomak.";
const served = editorContent([{ type: "paragraph", children: [{ type: "text", text: TEXT, marks: ["bold"] }] }]);
/** The last field says whether the text itself carries the "imported" mark. */
const imports: [string, Parameters<typeof insertImported>[1], boolean][] = [
  ["a file", served, false],
  ["Google Docs", served, false],
  ["a notebook", notebookContent([{ type: "paragraph", text: TEXT, imported: true }]), true],
  ["pasted text", importTextContent({ paragraphs: [TEXT], words: 3, importedAt: "2026-12-01T10:00:00.000Z", declared: true }), true],
];

const open: Editor[] = [];
afterEach(() => { for (const editor of open.splice(0)) editor.destroy(); });

/** A v4 sheet whose every change goes through the same function as in a real work, with a clock the test sets. */
function recorded(strict = false) {
  const editor = new Editor({ ...(strict && { enableContentCheck: true, onContentError: () => undefined }),
    element: document.createElement("div"), extensions: createEditorExtensionsV4(""), content: canonicalToTiptapV4(revisionZeroDocumentV4()) });
  open.push(editor);
  const recorder = new EvidenceRecorder(undefined, 4);
  const clock = { at: 0 };
  const kinds: (string | null)[] = [];
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    const change = [transaction, ...appendedTransactions];
    if (recordWithSource(recorder, change, NO_OBSERVATION, clock.at) === null) return;
    kinds.push(originOfChange(change, sourceOfChange(change, NO_OBSERVATION)));
  });
  const events = async (importBaseRevision?: number) => {
    recorder.close();
    const built = await recorder.takeSegment({
      ...(importBaseRevision !== undefined && { importBaseRevision }), documentId: "rad", sessionId: "sesija", segmentId: "odsjecak", evidenceProfileId: "standard-v1", sequenceFrom: 1, predecessorSegmentHash: null,
    });
    return built?.segment.events ?? [];
  };
  return { editor, clock, kinds, events };
}

describe("ordinary imports in the signed writing record", () => {
  it.each(imports)("%s: the text is recorded, its source is unattributed and nothing links it to an import", async (_name, content, marked) => {
    const { editor, kinds, events } = recorded();
    expect(insertImported(editor, content)).toBe(true);
    const [event, ...rest] = await events();
    expect(rest).toEqual([]);
    expect(event!.source).toBe("unattributed");
    expect(event).not.toHaveProperty("importId");
    expect(event).not.toHaveProperty("importManifestSha256");
    const steps = JSON.stringify(event!.steps);
    expect(steps).toContain(TEXT);
    // The only trace in the record is the mark on the text, and a file and Google Docs do not have even that.
    expect(steps.includes('"imported"')).toBe(marked);
    expect(kinds).toEqual(["imported_file"]);
  });

  it.each(imports)("%s: stays separate from program changes on both sides within the same burst", async (_name, content) => {
    const { editor, clock, events } = recorded();
    editor.view.dispatch(editor.state.tr.insertText("Prije.", 1));
    clock.at = 1;
    expect(insertImported(editor, content)).toBe(true);
    clock.at = 2;
    editor.view.dispatch(editor.state.tr.insertText("Poslije.", 1));
    const all = await events();
    expect(all.map(event => event.source)).toEqual(["unattributed", "unattributed", "unattributed"]);
    expect(all.map(event => ["Prije.", TEXT, "Poslije."].filter(text => JSON.stringify(event.steps).includes(text))))
      .toEqual([["Prije."], [TEXT], ["Poslije."]]);
  });

  it("a rejected insertion leaves the sheet and the record untouched", async () => {
    const { editor, kinds, events } = recorded(true);
    const before = editor.state.doc;
    expect(insertImported(editor, [{ type: "unknownNode" }])).toBe(false);
    expect(editor.state.doc.eq(before)).toBe(true);
    expect(kinds).toEqual([]);
    expect(await events()).toEqual([]);
  });

  it("control: a Studio import beside it is an event of its own, with its link", async () => {
    const { editor, clock, events } = recorded();
    const link = { importId: "00000000-0000-4000-8000-0000000000a1", importManifestSha256: "e".repeat(64) };
    insertImported(editor, served);
    clock.at = 1;
    editor.view.dispatch(asStudioImport(editor.state.tr.insertText("Studio.", 1), link));
    const all = await events();
    expect(all.map((event) => event.source)).toEqual(["unattributed", "import"]);
    expect(all[1]).toMatchObject(link);
  });
});

describe("confirmed M8 insertion", () => {
  const block = { type: "paragraph" as const, children: [{ type: "text" as const, text: TEXT, marks: [] }] };
  const receipt = {
    importId: "00000000-0000-4000-8000-0000000000a2", manifestSha256: "a".repeat(64), documentId: "rad", baseRevision: 0,
    content: { schemaVersion: 2, sources: [], nodes: [{ ...block, id: "00000000-0000-4000-8000-0000000000b1" }] },
  };
  it("isolates the insertion and writes only the signed binding", async () => {
    const { editor, events } = recorded();
    expect(insertImported(editor, editorContent([block]), receipt)).toBe(true);
    editor.view.dispatch(editor.state.tr.insertText("Poslije.", 1));
    const own = await events(0);
    expect(own).toHaveLength(1);
    expect(own[0]).toMatchObject({ source: "import", importId: receipt.importId, importManifestSha256: receipt.manifestSha256 });
    expect(JSON.stringify(own)).not.toContain(receipt.content.nodes[0]!.id);
    expect((await events())[0]?.source).toBe("unattributed");
  });
  it.each([
    { revision: undefined }, { revision: 1 }, { revision: 0, documentId: "drugi" },
    { revision: 0, text: "Zamjena" }, { revision: 0, manifestSha256: "x" },
  ])("keeps saving without a link on mismatch %j", async ({ revision, text, ...changes }) => {
    const { editor, events } = recorded();
    const paragraph = { ...block, children: [{ ...block.children[0]!, text: text ?? TEXT }] };
    expect(insertImported(editor, editorContent([paragraph]), { ...receipt, ...changes })).toBe(true);
    const [event] = await events(revision);
    expect(event?.source).toBe("unattributed");
    expect(event).not.toHaveProperty("importId");
  });
});
