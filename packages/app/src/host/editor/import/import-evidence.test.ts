// @vitest-environment jsdom
// TEH-51, step 1: what the writing record says TODAY about text brought in by the four ordinary imports.
// It pins the present state and changes nothing: the signed event has the source "unattributed" and no link to
// an import, while the change kind in the editor is already "imported_file". Only a Studio import has a link.
// Whoever gives ordinary imports a source of their own changes these expectations on purpose. Made-up text.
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
function recorded() {
  const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV4(""), content: canonicalToTiptapV4(revisionZeroDocumentV4()) });
  open.push(editor);
  const recorder = new EvidenceRecorder(undefined, 4);
  const clock = { at: 0 };
  const kinds: (string | null)[] = [];
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    const change = [transaction, ...appendedTransactions];
    if (recordWithSource(recorder, change, NO_OBSERVATION, clock.at) === null) return;
    kinds.push(originOfChange(change, sourceOfChange(change, NO_OBSERVATION)));
  });
  const events = async () => {
    recorder.close();
    const built = await recorder.takeSegment({
      documentId: "rad", sessionId: "sesija", segmentId: "odsjecak", evidenceProfileId: "standard-v1", sequenceFrom: 1, predecessorSegmentHash: null,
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

  it("an import joins the program change made just before it into one event", async () => {
    const { editor, clock, events } = recorded();
    editor.view.dispatch(editor.state.tr.insertText("Prije.", 1));
    clock.at = 1;
    insertImported(editor, served);
    const all = await events();
    expect(all.map((event) => event.source)).toEqual(["unattributed"]);
    expect(JSON.stringify(all[0]!.steps)).toContain("Prije.");
    expect(JSON.stringify(all[0]!.steps)).toContain(TEXT);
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
