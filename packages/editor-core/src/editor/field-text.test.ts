// ED-POB-11: what the text of a footnote says of where it came from, from the field to the segment. Invented texts only.
import { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { EDIT_STEP_FORMAT_V4 } from "../document/document/edit-step";
import { verifyCanonicalEvidencePayloadV2 } from "../document/forensics/evidence-chain-v2";
import { EvidenceRecorder } from "./capture";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { FieldText, type FieldSource } from "./field-text";
import { DUCTURA_CLIPBOARD_TYPE } from "./paste-claim";
import { createEditorExtensionsV4 } from "./schema";
import { asFieldText, NO_OBSERVATION, recordWithSource } from "./source";

const DOC = "11111111-1111-4111-8111-111111111111";
const WORD = { "text/plain": "x", "text/html": "<p class=MsoNormal style='mso-x:1'>x</p>" };
const PLAIN = { "text/plain": "x" };
const word = { source: "paste", paste: { kind: "external", external: "word" } };
const other = { source: "paste", paste: { kind: "external", external: "other" } };

/**
 * A field as the browser drives it: `beforeinput` with what is selected, the text changes, and `input` says how. An
 * input given as a text alone (`input`) comes without the selection.
 */
function open(initial = "") {
  const field = new FieldText(initial);
  let text = initial;
  const input = (now: string, inputType: string, isTrusted = true) => { text = now; field.input(now, { inputType, isTrusted }); };
  const change = (inputType: string, value: string, start: number, end: number, selected = [start, end] as const, trusted = true) => {
    field.before({ inputType, isTrusted: trusted }, ...selected);
    input(text.slice(0, start) + value + text.slice(end), inputType, trusted);
  };
  return {
    type: (value: string, start = text.length, end = start) => change("insertText", value, start, end),
    remove: (start: number, end: number) => change("deleteContentBackward", "", start, end),
    backspace: (at: number, count = 1) => change(count === 1 ? "deleteContentBackward" : "deleteWordBackward", "", at - count, at, [at, at]),
    del: (at: number) => change("deleteContentForward", "", at, at + 1, [at, at]),
    cut: (start: number, end: number) => change("deleteByCut", "", start, end),
    paste: (value: string, { start = text.length, end = start, from = PLAIN, trusted = true }: { start?: number; end?: number; from?: Record<string, string>; trusted?: boolean } = {}) => {
      field.paste({ clipboardData: { getData: (type: string) => from[type] ?? "" } as DataTransfer, isTrusted: trusted });
      change("insertFromPaste", value, start, end, [start, end], trusted);
    },
    drop: (value: string, at = text.length) => change("insertFromDrop", value, at, at, [0, 0]),
    dragOut: (start: number, end: number) => change("deleteByDrag", "", start, end),
    undo: (to: string) => input(to, "historyUndo"),
    redo: (to: string) => input(to, "historyRedo"),
    input,
    whole: () => field.whole(),
  };
}

describe("where the whole text of a field came from", () => {
  it("says nothing of an empty, a typed or an untouched text", () => {
    const field = open();
    expect(field.whole()).toBeNull();
    field.type("Utipkano.");
    expect(field.whole()).toBeNull();
    expect(open("Stara napomena.").whole()).toBeNull();
  });

  it("names a paste and where it was copied", () => {
    const field = open();
    field.paste("Zalijepljeno.", { from: WORD });
    expect(field.whole()).toEqual(word);
    const own = open();
    own.paste("Iz rada.", { from: { ...PLAIN, [DUCTURA_CLIPBOARD_TYPE]: DOC } });
    expect(own.whole()).toEqual({ source: "paste", paste: { kind: "ductura-document", refId: DOC } });
  });

  it("does not call a typed note with a pasted link pasted, nor a pasted one with a typed letter", () => {
    const field = open();
    field.type("Vidi ");
    field.paste("https://primjer.invalid/10.1/x");
    expect(field.whole()).toBeNull();
    field.remove(0, 5);
    expect(field.whole()).toEqual(other);
    field.type(".");
    expect(field.whole()).toBeNull();
  });

  it("does not count spaces at the edges, but does count one typed inside", () => {
    const field = open();
    field.type(" \n");
    field.paste("Zalijepljeno");
    field.type(" \u00a0");
    expect(field.whole()).toEqual(other);
    field.type(" ", 6);
    expect(field.whole()).toBeNull();
  });

  it("counts a paste over the same typed letters, whole or in part", () => {
    const field = open();
    field.type("Napomena");
    field.paste("Napomena", { start: 0, end: 8 });
    expect(field.whole()).toEqual(other);
    const part = open();
    part.type("aaab");
    part.paste("aaa", { start: 0, end: 3 });
    expect(part.whole()).toBeNull();
    part.remove(3, 4);
    expect(part.whole()).toEqual(other);
  });

  it("follows Undo and Redo of the field", () => {
    const field = open();
    field.type("Prvo");
    field.remove(0, 4);
    field.paste("Isto");
    field.undo("");
    expect(field.whole()).toBeNull();
    field.redo("Isto");
    expect(field.whole()).toEqual(other);
    field.type("!");
    field.undo("Isto");
    expect(field.whole()).toEqual(other);
    field.undo("Nikad viđeno");
    expect(field.whole()).toBeNull();
  });

  it("says nothing of a text that Undo brings back when it was once typed and once pasted", () => {
    const over = open();
    over.type("Isto");
    over.paste("Isto", { start: 0, end: 4 });
    over.undo("Isto");
    expect(over.whole()).toBeNull();
    const cut = open();
    cut.type("Isto");
    cut.cut(0, 4);
    cut.paste("Isto");
    cut.undo("");
    cut.undo("Isto");
    expect(cut.whole()).toBeNull();
    cut.type("!");
    cut.remove(4, 5);
    expect(cut.whole()).toBeNull();
    // Pasted both times, from two places: pasted, and no place is named.
    const twice = open();
    twice.paste("Isto", { from: WORD });
    twice.paste("Isto", { start: 0, end: 4 });
    twice.undo("Isto");
    expect(twice.whole()).toEqual({ source: "paste" });
  });

  it("takes out the letters that were selected and not their like beside them", () => {
    const both = () => { const field = open(); field.paste("Isto"); field.type("Isto"); return field; };
    const first = both();
    first.remove(0, 4);
    expect(first.whole()).toBeNull();
    const second = both();
    second.remove(4, 8);
    expect(second.whole()).toEqual(other);
    const word = both();
    word.backspace(4, 4);
    expect(word.whole()).toBeNull();
    const letters = open();
    letters.paste("aa");
    letters.type("a");
    letters.del(0);
    letters.backspace(1);
    expect(letters.whole()).toBeNull();
    // Without the selection the two cannot be told apart.
    const unseen = both();
    unseen.input("Isto", "deleteContentBackward");
    expect(unseen.whole()).toBeNull();
  });

  it("counts a letter typed over the same pasted one as typed", () => {
    const field = open();
    field.paste("Isto");
    field.type("s", 1, 2);
    expect(field.whole()).toBeNull();
  });

  it("keeps the old words of an edited note as they were", () => {
    const field = open("Stara napomena.");
    field.paste(" Dodano.");
    expect(field.whole()).toBeNull();
    field.paste("Sasvim nova.", { start: 0, end: 23 });
    expect(field.whole()).toEqual(other);
  });

  it("names a drop, keeps a move inside the field as it was and mixes no two sources", () => {
    const field = open();
    field.drop("Dovučeno ovamo.");
    expect(field.whole()).toEqual({ source: "drop" });
    field.dragOut(0, 9);
    field.drop("Dovučeno ", 6);
    expect(field.whole()).toEqual({ source: "drop" });
    field.paste(" Zalijepljeno.");
    expect(field.whole()).toBeNull();

    const typed = open();
    typed.type("Prva druga");
    typed.dragOut(0, 5);
    typed.drop("Prva ");
    expect(typed.whole()).toBeNull();
    const pasted = open();
    pasted.paste("Prva druga", { from: WORD });
    pasted.dragOut(0, 5);
    pasted.drop(" Prva", 5);
    // The browser moved the space too, so the letters cannot be told.
    expect(pasted.whole()).toBeNull();
    const all = open();
    all.type(" Prva druga ");
    all.dragOut(0, 12);
    all.drop("Prva druga");
    expect(all.whole()).toBeNull();
  });

  it("names no place for a text pasted from two, and does for two pastes from one", () => {
    const field = open();
    field.paste("Prvo.", { from: WORD });
    field.paste(" Drugo.", { from: WORD });
    expect(field.whole()).toEqual(word);
    field.paste(" Treće.");
    expect(field.whole()).toEqual({ source: "paste" });
  });

  it("believes no event that did not come from the reader's own hand", () => {
    const field = open();
    field.paste("Umjetno.", { trusted: false });
    expect(field.whole()).toBeNull();
    field.input("Umjetno i dalje.", "insertFromDrop", false);
    expect(field.whole()).toBeNull();
  });
});

const NOTE = `${"Ogledna napomena. ".repeat(14)}Kraj.`;
const P = "aaaaaaaa-0000-4000-8000-aaaaaaaaaaaa";

/** The events of a segment in which `run` writes notes into "Uvod ", each saved by a click as the dialog does. */
async function recorded(run: (editor: Editor, save: (text: string, over: 0 | 1, from: FieldSource | null) => void) => void) {
  const editor = new Editor({
    element: null, extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS,
    content: { type: "doc", content: [{ type: "paragraph", attrs: { nodeId: P }, content: [{ type: "text", text: "Uvod " }] }] },
  });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  const recorder = new EvidenceRecorder(undefined, 4);
  let at = 1_000;
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    const all: Transaction[] = [transaction, ...appendedTransactions];
    if (all.some((tr) => tr.docChanged)) recordWithSource(recorder, all, NO_OBSERVATION, at += 5_000);
  });
  run(editor, (text, over, from) => {
    const note = editor.schema.nodes.footnote!.create({ text });
    editor.view.dispatch(asFieldText(editor.state.tr.replaceWith(6, 6 + over, note), from));
  });
  recorder.close();
  const built = await recorder.takeSegment({ documentId: DOC, sessionId: "s", segmentId: "g", evidenceProfileId: "p", sequenceFrom: 1, predecessorSegmentHash: null });
  editor.destroy();
  const payload = await verifyCanonicalEvidencePayloadV2(built!.bytes, EDIT_STEP_FORMAT_V4);
  if (!payload.ok) throw new Error(payload.reason);
  return payload.segment.events;
}
const pastedWhole = (text: string, from = WORD as Record<string, string>) => { const field = open(); field.paste(text, { from }); return field.whole(); };

describe("a note in the record", () => {
  it("is one paste with all its characters and the place it was copied", async () => {
    const events = await recorded((_, save) => save(NOTE, 0, pastedWhole(NOTE)));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ source: "paste", pasteExternal: "word" });
    // The server counts the characters of the note that the step carries.
    const notes = (events[0]!.steps as unknown as { slice?: { content: { type: string; text?: string }[] } }[]).flatMap((step) => step.slice?.content ?? []);
    expect(notes.map((node) => [node.type, node.text?.length])).toEqual([["footnote", NOTE.length]]);
  });

  it("is a drop when it was dropped, and stays not observed otherwise", async () => {
    const [dropped] = await recorded((_, save) => save(NOTE, 0, { source: "drop" }));
    expect(dropped).toMatchObject({ source: "drop" });
    expect(dropped).not.toHaveProperty("pasteExternal");
    const [typed] = await recorded((_, save) => save(NOTE, 0, null));
    expect(typed).toMatchObject({ source: "unattributed" });
    expect(typed).not.toHaveProperty("pasteExternal");
  });

  it("names a pasted edit by all the text it leaves, and Undo of it is not observed", async () => {
    const events = await recorded((editor, save) => {
      save("Stara.", 0, null);
      save("Stara. Dodano.", 1, null);
      save("Nova.", 1, pastedWhole("Nova.", PLAIN));
      editor.commands.undo();
    });
    expect(events.map((event) => event.source)).toEqual(["unattributed", "unattributed", "paste", "unattributed"]);
    expect(events[2]).toMatchObject({ pasteExternal: "other" });
    expect(events[3]).not.toHaveProperty("pasteExternal");
  });

  it("writes a copy from a Ductura work without a claim about text of the sheet", async () => {
    const [event] = await recorded((_, save) => save(NOTE, 0, pastedWhole(NOTE, { ...PLAIN, [DUCTURA_CLIPBOARD_TYPE]: DOC })));
    expect(event).toMatchObject({ source: "paste" });
    expect(event).not.toHaveProperty("pasteOrigin");
    expect(event).not.toHaveProperty("pasteExternal");
  });
});
