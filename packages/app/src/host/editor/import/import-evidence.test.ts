// @vitest-environment jsdom
// R-48: an ordinary import is one event, apart from the program changes beside it.
// Its local kind is imported_file. Only the Studio path binds a receipt to the event.
import { Editor } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { afterEach, describe, expect, it } from "vitest";

import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV4 } from "@/client/replay-record/replay-steps";
import { originOfChange } from "@/components/editor/origin/origin-tracker";
import { revisionZeroDocumentV4, REVISION_ZERO_V4_JCS } from "@/domain/document/revision-zero";
import { asStudioImport, canonicalToTiptapV4, createEditorExtensionsV4, EvidenceRecorder, NO_OBSERVATION, recordWithSource, sourceOfChange } from "@/editor";

import { FIXTURE_V4 } from "../../../../../editor-core/src/document/document/fixture-v4";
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
  const segment = async () => {
    recorder.close();
    return recorder.takeSegment({
      documentId: "rad", sessionId: "sesija", segmentId: "odsjecak", evidenceProfileId: "standard-v1", sequenceFrom: 1, predecessorSegmentHash: null,
    });
  };
  const events = async () => (await segment())?.segment.events ?? [];
  return { editor, clock, kinds, events, segment };
}

describe("ordinary imports in the signed writing record", () => {
  it("fills the sole initial blank paragraph without adding a blank line", () => {
    const { editor } = recorded();
    const before = editor.state.doc;
    expect(insertImported(editor, served)).toBe(true);
    expect(editor.state.doc.childCount).toBe(1);
    expect(editor.state.doc.firstChild!.textContent).toBe(TEXT);
    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.eq(before)).toBe(true);
  });

  it.each(["image", "table", "formula"])("keeps the final %s through import, undo, redo and replay", async (type) => {
    const { editor, clock, kinds, segment } = recorded();
    const last = canonicalToTiptapV4(FIXTURE_V4).content.find((node) => node.type === type)!;
    const atom = editor.schema.nodeFromJSON({ ...last, attrs: { ...last.attrs, nodeId: null } });
    const at = editor.state.doc.content.size;
    editor.view.dispatch(editor.state.tr.insert(at, atom));
    editor.commands.setNodeSelection(at);
    const before = editor.state.doc;
    expect(before.lastChild!.type.name).toBe(type);

    clock.at++;
    const content = notebookContent([{ type: "paragraph", text: TEXT, imported: true }]);
    expect(insertImported(editor, content)).toBe(true);
    const after = editor.state.doc;
    expect(after.childCount).toBe(before.childCount + 1);
    expect(after.child(before.childCount - 1).eq(before.lastChild!)).toBe(true);
    expect(after.lastChild!.textContent).toBe(TEXT);
    expect(after.lastChild!.firstChild!.marks.map((mark) => mark.type.name)).toEqual(["imported"]);
    expect(kinds.at(-1)).toBe("imported_file");
    clock.at++;
    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.eq(before)).toBe(true);
    clock.at++;
    expect(editor.commands.redo()).toBe(true);
    expect(editor.state.doc.eq(after)).toBe(true);

    const built = await segment();
    if (!built) throw new Error("Missing import record");
    const player = await buildReplayPlayer({
      startDocument: REVISION_ZERO_V4_JCS, segments: [new TextDecoder().decode(built.bytes)],
      head: { segmentCount: 1, segmentHash: built.sha256 }, resumeDocuments: {},
    }, createBrowserReplayStepsV4());
    if (!player.ok) throw new Error(player.reason);
    expect(player.documentAt(player.total)).toEqual(editor.getJSON());
  });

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

  it("reports a filtered import as refused and records only the accepted retry", async () => {
    const { editor, kinds, events } = recorded();
    const before = editor.state.doc;
    let attempts = 0;
    editor.registerPlugin(new Plugin({
      filterTransaction(tr) {
        if (!tr.docChanged) return true;
        attempts++;
        return attempts > 1;
      },
    }));

    expect(insertImported(editor, served)).toBe(false);
    expect(attempts).toBe(1);
    expect(editor.state.doc).toBe(before);
    expect(kinds).toEqual([]);

    expect(insertImported(editor, served)).toBe(true);
    expect(editor.state.doc.textContent).toBe(TEXT);
    expect(kinds).toEqual(["imported_file"]);
    const all = await events();
    expect(all).toHaveLength(1);
    expect(all[0]!.source).toBe("unattributed");
    expect(all[0]).not.toHaveProperty("importId");
    expect(JSON.stringify(all[0]!.steps)).toContain(TEXT);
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
