// @vitest-environment node
import { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Transaction } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { EDIT_STEP_FORMAT_V4, EDIT_STEP_FORMAT_V5, parseEditSteps } from "../../document/edit-step";
import { revisionZeroDocumentV4, revisionZeroDocumentV5 } from "../../document/revision-zero";
import { replayEvidenceSegmentsV2 } from "../evidence-replay-v2";
import type { JcsJsonValue } from "../jcs";
import { createBrowserAcademicReplayer } from "./edit-steps-versioned-browser-replayer";
import { changeOf, EvidenceRecorder } from "../../../editor/capture";
import { V4_CORE_EXTENSIONS } from "../../../editor/extensions-v4";
import { canonicalToTiptapV4, canonicalToTiptapV5 } from "../../../editor/interop-v4";
import { withoutEmptyMarkAttrs } from "./mark-attrs";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "../../../editor/schema";

/**
 * Contract v4 §9: an optional attribute a mark does not have is absent from a step. The server refuses `null` for good,
 * and nothing written after that is sent. Every mark of the editor goes through the changes a person makes with it.
 */
const VERSIONS = [
  {
    version: 4, format: EDIT_STEP_FORMAT_V4, zero: revisionZeroDocumentV4(),
    content: canonicalToTiptapV4(revisionZeroDocumentV4()), extensions: createEditorExtensionsV4,
  },
  {
    version: 5, format: EDIT_STEP_FORMAT_V5, zero: revisionZeroDocumentV5(),
    content: canonicalToTiptapV5(revisionZeroDocumentV5()), extensions: createEditorExtensionsV5,
  },
] as const;

const context = {
  documentId: "rad-ogledni", sessionId: "sesija-ogledna", segmentId: "segment-ogledni",
  evidenceProfileId: "profil-ogledni", sequenceFrom: 1, predecessorSegmentHash: null,
};

/** The attributes each mark cannot be without. A new mark with attributes has to be named here. */
const REQUIRED: Record<string, object> = {
  highlight: { color: "#f2d24b" }, lang: { lang: "en" }, link: { href: "https://prva.invalid/" }, paste: { pasteId: "11111111-1111-4111-8111-111111111111" },
  textColor: { color: "red" }, underlineStyle: { style: "double" },
};
/** Where a text comes from is set with the text, never on or off it afterwards. */
const PROVENANCE = ["paste", "imported"];

/** Every `attrs` of a mark in `value`, at any depth. */
function markAttrs(value: unknown): object[] {
  if (Array.isArray(value)) return value.flatMap(markAttrs);
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, held]) => {
    const marks = (key === "marks" ? held : key === "mark" ? [held] : []) as { attrs?: object }[];
    return [...marks.flatMap(({ attrs }) => attrs ? [attrs] : []), ...markAttrs(held)];
  });
}

describe.each(VERSIONS)("the marks of a recorded step, v$version", ({ version, format, zero, content, extensions }) => {
  const newEditor = () => {
    const editor = new Editor({ element: null, extensions: extensions(), enableCoreExtensions: V4_CORE_EXTENSIONS, content: content as object });
    editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
    return editor;
  };
  const probe = newEditor();
  const names = Object.keys(probe.schema.marks);
  probe.destroy();

  it.each([...names, "paste with a source"])("%s", async (name) => {
    const editor = newEditor();
    const type = editor.schema.marks[name.split(" ")[0]!]!;
    const mark = type.create({ ...REQUIRED[type.name], ...(name.endsWith("source") && { sourceId: "22222222-2222-4222-8222-222222222222" }) });
    const recorder = new EvidenceRecorder(100, version);
    let at = 0;
    let changes = 0;
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      const all: Transaction[] = [transaction, ...appendedTransactions];
      if (all.some((tr) => tr.docChanged)) {
        recorder.record(changeOf(all, "editor", at));
        changes += 1;
      }
      at += 200;
    });
    const pause = () => editor.view.dispatch(closeHistory(editor.state.tr));
    const send = (tr: Transaction) => { editor.view.dispatch(tr); pause(); };
    const back = (command: "undo" | "redo") => { expect(editor.commands[command]()).toBe(true); pause(); };

    send(editor.state.tr.insertText("Prvi ", 1));
    send(editor.state.tr.insert(6, editor.schema.text("označeni tekst", [mark])));
    // The paragraph is divided inside the mark, joined, and divided again.
    send(editor.state.tr.split(10));
    back("undo");
    back("redo");
    back("undo");
    // A part of it is taken out, brought back, and put in at another place.
    const part = editor.state.doc.slice(8, 12);
    send(editor.state.tr.delete(8, 12));
    back("undo");
    back("redo");
    send(editor.state.tr.replace(1, 1, part));
    back("undo");
    back("undo");
    if (!PROVENANCE.includes(type.name)) {
      send(editor.state.tr.addMark(1, 4, mark));
      back("undo");
      back("redo");
      send(editor.state.tr.removeMark(1, 4, mark));
      back("undo");
    }

    recorder.close();
    const built = (await recorder.takeSegment(context))!;
    editor.destroy();
    expect(built.eventCount).toBe(changes);
    const { events } = built.segment;
    for (const event of events) expect(parseEditSteps(format, event.steps)).toMatchObject({ ok: true });
    const attrs = markAttrs(events);
    expect(attrs.length > 0).toBe(Object.keys(mark.attrs).length > 0);
    expect(attrs.flatMap(Object.values)).not.toContain(null);
    for (const one of attrs) expect(one).toEqual(Object.fromEntries(Object.entries(mark.attrs).filter(([, value]) => value !== null)));
    expect(await replayEvidenceSegmentsV2(zero as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(version))).toEqual({
      ok: true, canonicalDocument: new TextDecoder().decode(built.document), documentSha256: built.segment.finalDocumentHash,
    });
  });

  it("reads a mark with the attribute absent and as `null`, each as written", () => {
    for (const source of [{}, { sourceId: null }, { sourceId: "22222222-2222-4222-8222-222222222222" }]) {
      const slice = { content: [{ type: "text", text: "Tekst", marks: [{ type: "paste", attrs: { pasteId: "11111111-1111-4111-8111-111111111111", ...source } }] }] };
      const read = parseEditSteps(format, [{ stepType: "replace", from: 1, to: 1, slice }]);
      expect(read).toMatchObject({ ok: true });
      expect(markAttrs(read)).toEqual([{ pasteId: "11111111-1111-4111-8111-111111111111", ...source }]);
    }
  });
});

it("a step without an empty mark attribute is the same object, and blocks keep their empty fields", () => {
  const block = { type: "paragraph", attrs: { nodeId: null }, content: [{ type: "text", text: "Tekst", marks: [{ type: "bold" }] }] };
  const step = { stepType: "replace", from: 0, to: 0, slice: { content: [block] } };
  expect(withoutEmptyMarkAttrs(step)).toBe(step);
  const paste = { type: "paste", attrs: { pasteId: "11111111-1111-4111-8111-111111111111", sourceId: null } };
  const marked = { ...step, slice: { content: [{ ...block, content: [{ type: "text", text: "Tekst", marks: [paste] }] }] } };
  expect(withoutEmptyMarkAttrs(marked).slice.content[0]).toEqual({
    ...block, content: [{ type: "text", text: "Tekst", marks: [{ type: "paste", attrs: { pasteId: "11111111-1111-4111-8111-111111111111" } }] }],
  });
  expect(withoutEmptyMarkAttrs({ stepType: "addMark", from: 1, to: 2, mark: paste }).mark.attrs).toEqual({ pasteId: "11111111-1111-4111-8111-111111111111" });
});
