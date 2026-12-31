// @vitest-environment jsdom
// ED-POB-38: the field of a footnote. Invented text only.
import { Fragment, Slice } from "@tiptap/pm/model";
import { afterEach, describe, expect, it } from "vitest";

import { FieldText } from "./field-text";
import { createNoteEditor, writtenNote } from "./note-editor";

(globalThis as { ClipboardEvent?: unknown }).ClipboardEvent ??= Event;
afterEach(() => { document.body.innerHTML = ""; });

const make = (initial: Parameters<typeof createNoteEditor>[0]["initial"]) => createNoteEditor({
  element: document.body.appendChild(document.createElement("div")),
  initial, field: new FieldText(""), attributes: {}, onChange: () => {},
});
const text = (value: string, marks: string[] = []) => ({ type: "text" as const, text: value, marks: marks as never });

describe("writtenNote", () => {
  it("writes a note without marks as plain text, trimmed", () => {
    const editor = make("  Obična bilješka. ");
    expect(writtenNote(editor.state.doc)).toEqual({ text: "Obična bilješka.", content: null });
    editor.destroy();
  });

  it("keeps marks, merges equal neighbours and trims the ends of the content", () => {
    const editor = make([text(" Vidi "), text("op", ["italic"]), text("is ", ["italic"])]);
    expect(writtenNote(editor.state.doc)).toEqual({ text: "Vidi opis", content: [text("Vidi "), text("opis", ["italic"])] });
    editor.destroy();
  });

  it("is empty for an empty field and null past what the document takes", () => {
    const editor = make("   ");
    expect(writtenNote(editor.state.doc)).toEqual({ text: "", content: null });
    editor.commands.insertContentAt(1, "a".repeat(2001));
    expect(writtenNote(editor.state.doc)).toBeNull();
    editor.destroy();
  });

  it("flattens pasted paragraphs into the one line of the note", () => {
    const editor = make("");
    editor.view.pasteHTML("<p>Prvi</p><p><b>drugi</b><sup>2</sup></p>");
    expect(writtenNote(editor.state.doc)).toEqual({ text: "Prvi drugi2", content: [text("Prvi "), text("drugi", ["bold"]), text("2")] });
    editor.destroy();
  });

  it("takes the plain text of a copy when the field cannot hold all of it", () => {
    const editor = make("");
    const slice = editor.state.schema.text("Vidi ");
    const event = { clipboardData: { getData: () => "Vidi \n[Ogledni vrt.]" } } as unknown as ClipboardEvent;
    const handled = editor.view.someProp("handlePaste", (paste) =>
      paste(editor.view, event, new Slice(Fragment.from(slice), 0, 0)));
    expect(handled).toBe(true);
    expect(writtenNote(editor.state.doc)).toEqual({ text: "Vidi [Ogledni vrt.]", content: null });
    editor.destroy();
  });
});
