// @vitest-environment jsdom
// ED-POB-38: a footnote with formatted text and a citation (document v4, `content`) is read, kept and given back as it
// came; no command of the editor writes one. Invented text only.
import { Editor } from "@tiptap/core";
import { redo, undo } from "@tiptap/pm/history";
import type { Transaction } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { withFootnoteContent, footnoteWords } from "../document/citation/footnote-words";
import { parseEditSteps, EDIT_STEP_FORMAT_V3, EDIT_STEP_FORMAT_V4 } from "../document/document/edit-step";
import { revisionZeroDocumentV4 } from "../document/document/revision-zero";
import { validateVersionedDocument } from "../document/document/validate";
import { validateDocumentV4, validateDocumentV5 } from "../document/document/validate-v4";
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import { canonicalizeJcs, type JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { removedRangeCanonical } from "../document/forensics/replay/edit-steps-v1-rules";
import { EvidenceRecorder, changeOf } from "./capture";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { replaceAllTransaction, searchDocument } from "./find-replace";
import { canonicalToTiptapV4, canonicalToTiptapV5, tiptapToCanonicalV4, tiptapToCanonicalV5 } from "./interop-v4";
import { createEditorExtensionsV4 } from "./schema";
import { storableDocumentV4 } from "./storable-text";

const SOURCE = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", type: "book", authors: [{ kind: "person", family: "Ogledna", given: "Ana" }],
  year: 2019, title: "Izvor 1", place: "Zagreb", publisher: "Ogledna naklada",
};
const plain = (text: string) => ({ type: "text", text, marks: [] });
// The footnote of the server's golden vector `v4-footnote-with-content`.
const NOTE = {
  type: "footnote", text: "Usp. ogledni pregled, str. 4.",
  content: [
    plain("Usp. "),
    { type: "citation", sourceId: SOURCE.id, locator: "str. 4" },
    { type: "text", text: "ogledni pregled", marks: ["bold", "italic", { type: "link", href: "https://primjer.invalid/pregled" }] },
    plain(", str. 4."),
  ],
};
const SCRIPT_NOTE = {
  type: "footnote", text: "H2O, x2",
  content: [
    plain("H"), { type: "text", text: "2", marks: ["sub"] }, plain("O, x"),
    { type: "text", text: "2", marks: ["bold", "sup", { type: "link", href: "https://primjer.invalid/pregled" }] },
  ],
};
const OLD = { type: "footnote", text: "Obična bilješka." };
const documentOf = (schemaVersion: number, ...children: unknown[]) => ({
  schemaVersion, sources: [SOURCE],
  nodes: [{ type: "paragraph", id: "11111111-1111-4111-8111-111111111111", children: [plain("Kompostiranje u gradu"), ...children] }],
});
const jcs = (value: unknown) => canonicalizeJcs(value as JcsJsonValue);

function editorOf(value: unknown) {
  const read = validateDocumentV4(value);
  if (!read.ok) throw new Error(JSON.stringify(read.errors));
  return new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV4(read.doc) });
}
const back = (editor: Editor) => {
  const out = tiptapToCanonicalV4(editor.getJSON());
  if (!out.ok) throw new Error(JSON.stringify(out));
  return out.doc;
};

describe("a footnote with formatted content", () => {
  it.each([[4, NOTE], [5, NOTE], [4, OLD], [5, OLD], [4, SCRIPT_NOTE], [5, SCRIPT_NOTE]])("opens in a v%i work and is given back unchanged", (version, note) => {
    const value = documentOf(version, note);
    const read = version === 4 ? validateDocumentV4(value) : validateDocumentV5(value);
    expect(read).toEqual({ ok: true, doc: value });
    if (!read.ok) return;
    const out = version === 4 ? tiptapToCanonicalV4(canonicalToTiptapV4(read.doc as never)) : tiptapToCanonicalV5(canonicalToTiptapV5(read.doc as never));
    expect(out.ok && jcs(out.doc)).toBe(jcs(value));
  });

  it.each([4, 5])("rejects conflicting script marks in v%i", (version) => {
    const invalid = { type: "footnote", text: "2", content: [{ type: "text", text: "2", marks: ["sup", "sub"] }] };
    const validate = version === 4 ? validateDocumentV4 : validateDocumentV5;
    const result = validate(documentOf(version, invalid));
    expect(result.ok ? [] : result.errors.map(({ path, code }) => [path, code]))
      .toEqual([["$.nodes[0].children[1].content[0].marks", "MARKS_EXCLUSIVE"]]);
  });

  it("stays as it was while the text around it is written, and through undo and redo", () => {
    const editor = editorOf(documentOf(4, NOTE, OLD));
    const start = jcs(back(editor));
    editor.view.dispatch(editor.state.tr.insertText("Malo ", 1));
    expect((back(editor).nodes[0] as { children: unknown[] }).children.slice(1)).toEqual([NOTE, OLD]);
    const written = jcs(back(editor));
    // The note is taken out with a key and brought back.
    editor.commands.setTextSelection(28);
    editor.view.dispatch(editor.state.tr.delete(27, 28));
    expect(jcs(back(editor))).not.toContain("Usp. ");
    undo(editor.state, editor.view.dispatch);
    expect(jcs(back(editor))).toContain(jcs(NOTE));
    while (undo(editor.state, editor.view.dispatch));
    expect(jcs(back(editor))).toBe(start);
    while (redo(editor.state, editor.view.dispatch));
    expect([written, jcs(back(editor))].every((text) => text.includes("Malo Kompostiranje"))).toBe(true);
    editor.destroy();
  });

  it("is refused in v3, and with a field, a mark or a node the contract does not have", () => {
    const v3 = validateVersionedDocument(documentOf(3, NOTE));
    expect(v3.ok ? [] : v3.errors.map((e) => [e.path, e.code])).toEqual([["$.nodes[0].children[1].content", "UNKNOWN_FIELD"]]);
    const errorsOf = (note: unknown) => {
      const out = validateDocumentV4(documentOf(4, note));
      return out.ok ? [] : out.errors.map((e) => [e.path.replace("$.nodes[0].children[1]", ""), e.code]);
    };
    expect(errorsOf({ ...NOTE, look: "x" })).toEqual([[".look", "UNKNOWN_FIELD"]]);
    expect(errorsOf({ ...NOTE, content: [] })).toEqual([[".content", "FOOTNOTE_CONTENT_INVALID"]]);
    expect(errorsOf({ ...NOTE, text: "Drugi tekst" })).toEqual([[".text", "FOOTNOTE_TEXT_MISMATCH"]]);
    expect(errorsOf({ type: "footnote", text: "a2", content: [{ type: "text", text: "a2", marks: ["underline"] }] })).toEqual([[".content[0].marks[0]", "FOOTNOTE_CONTENT_INVALID"]]);
    expect(errorsOf({ type: "footnote", text: "a", content: [plain("a"), OLD] })).toEqual([[".content[1]", "FOOTNOTE_CONTENT_INVALID"]]);
    const step = [{ stepType: "replace", from: 1, to: 1, slice: { content: [NOTE] } }];
    expect(parseEditSteps(EDIT_STEP_FORMAT_V3, step)).toMatchObject({ ok: false });
    expect(parseEditSteps(EDIT_STEP_FORMAT_V4, step)).toMatchObject({ ok: true });
  });

  it("is recorded and replayed with its content, moved, and removed", async () => {
    const zero = revisionZeroDocumentV4();
    const editor = editorOf(zero);
    const recorder = new EvidenceRecorder(undefined, 4);
    let at = 0;
    const record = (tr: Transaction) => { editor.view.dispatch(tr); recorder.record(changeOf([tr], "editor", (at += 1000))); };
    const { footnote } = editor.schema.nodes;
    record(editor.state.tr.setDocAttribute("sources", [SOURCE]).insertText("Tekst", 1));
    record(editor.state.tr.insert(6, [footnote!.create({ text: NOTE.text, content: NOTE.content }), footnote!.create({ text: OLD.text })]));
    record(editor.state.tr.delete(1, 3));
    record(editor.state.tr.delete(4, 6));
    record(editor.state.tr.insert(4, [footnote!.create({ text: NOTE.text, content: NOTE.content }), footnote!.create({ text: OLD.text })]));
    record(editor.state.tr.delete(5, 6));
    recorder.close();
    const built = (await recorder.takeSegment({
      documentId: "rad-ogledni", sessionId: "sesija-ogledna", segmentId: "segment-ogledni",
      evidenceProfileId: "profil-ogledni", sequenceFrom: 1, predecessorSegmentHash: null,
    }))!;
    expect(built.eventCount).toBe(6);
    const replayed = await replayEvidenceSegmentsV2(zero as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(4));
    expect(replayed).toEqual({ ok: true, canonicalDocument: new TextDecoder().decode(built.document), documentSha256: built.segment.finalDocumentHash });
    expect(new TextDecoder().decode(built.document)).toContain(jcs(NOTE));
    editor.destroy();
  });

  it("changes the bytes of a removed range only where one of its footnotes has content", () => {
    const editor = editorOf(documentOf(4, NOTE, OLD));
    const { doc } = editor.state;
    const before = JSON.stringify(doc.toJSON());
    expect(removedRangeCanonical(doc, 23, 24)).toBe('{"content":[{"attrs":{"text":"Obična bilješka."},"type":"footnote"}]}');
    expect(JSON.parse(removedRangeCanonical(doc, 22, 24))).toEqual({ content: [
      { type: "footnote", attrs: { text: NOTE.text, content: NOTE.content } }, { type: "footnote", attrs: { text: OLD.text, content: null } },
    ] });
    // The JSON of a range shares its attributes with the document, which must not change.
    expect(JSON.stringify(doc.toJSON())).toBe(before);
    editor.destroy();
  });

  it("is left alone by replace all and by the clean up of text", () => {
    const editor = editorOf(documentOf(4, NOTE, { type: "footnote", text: "Drugi pregled." }));
    const result = searchDocument(editor.state.doc, { text: "pregled", matchCase: false, wholeWord: false } as never)!;
    const out = replaceAllTransaction(editor.state, result, "prikaz");
    if (!out.ok) throw new Error(JSON.stringify(out));
    editor.view.dispatch(out.tr);
    expect((back(editor).nodes[0] as { children: unknown[] }).children.slice(1)).toEqual([NOTE, { type: "footnote", text: "Drugi prikaz." }]);
    const value = documentOf(4, NOTE) as never;
    expect(storableDocumentV4(value)).toEqual(value);
    editor.destroy();
  });

  it("is copied with its content; HTML whose content does not hold gives a plain note", () => {
    const editor = editorOf(documentOf(4, NOTE));
    const html = editor.getHTML();
    const read = (from: string) => { const other = editorOf(documentOf(4)); other.commands.setContent(from); const json = jcs(other.getJSON()); other.destroy(); return json; };
    expect(read(html)).toContain(jcs(NOTE.content));
    const broken = read(html.replace("ogledni pregled, str. 4.", "drugi tekst"));
    expect(broken).toContain('"text":"Usp. drugi tekst"');
    expect(broken).not.toContain("ogledni pregled");
    editor.destroy();
  });

  it("reads as its words with the citation in its place", () => {
    expect(footnoteWords(NOTE as never, () => "(Ogledna, 2019)")).toBe("Usp. (Ogledna, 2019)ogledni pregled, str. 4.");
    expect(footnoteWords(OLD, () => "x")).toBe(OLD.text);
    const old = [plain("a"), OLD];
    expect(withFootnoteContent(old)).toBe(old);
    expect(withFootnoteContent([plain("a"), NOTE, OLD])).toEqual([plain("a"), ...NOTE.content, OLD]);
  });
});
