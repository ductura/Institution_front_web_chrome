// @vitest-environment jsdom
// ED-POB-38: the field of a footnote. Invented text only.
import { Fragment, Slice } from "@tiptap/pm/model";
import { afterEach, describe, expect, it } from "vitest";

import { FieldText } from "./field-text";
import { createNoteEditor, noteRuns, writtenNote } from "./note-editor";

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

// ED-POB-11: where the field's text came from, which the record takes when the note is saved.
describe("the source of a note's text", () => {
  const open = () => {
    const field = new FieldText("");
    const editor = createNoteEditor({
      element: document.body.appendChild(document.createElement("div")),
      initial: "", field, attributes: {}, onChange: () => {},
    });
    const dom = (name: "paste" | "drop") => editor.view.someProp("handleDOMEvents", (on) => {
      on[name]?.(editor.view, { isTrusted: true, clipboardData: { types: [], getData: () => "" } } as never);
      return true;
    });
    const paste = (value: string) => {
      dom("paste");
      editor.view.dispatch(editor.state.tr.insertText(value));
    };
    /** What the view does when the selected letters are dropped on the start of the note. */
    const dropAtStart = (move: boolean) => {
      editor.view.dragging = { slice: editor.state.selection.content(), move };
      dom("drop");
      const { from, to } = editor.state.selection;
      const words = editor.state.doc.textBetween(from, to);
      const tr = move ? editor.state.tr.deleteSelection() : editor.state.tr;
      editor.view.dispatch(tr.insertText(words, 1).setMeta("uiEvent", "drop"));
      editor.view.dragging = null;
    };
    return { field, editor, paste, dropAtStart };
  };

  it("does not call typed letters dropped ones after they are moved or copied within the field", () => {
    for (const move of [true, false]) {
      const { field, editor, dropAtStart } = open();
      editor.commands.insertContent("jedan dva");
      editor.commands.setTextSelection({ from: 7, to: 10 });
      dropAtStart(move);
      expect(field.whole()).toBeNull();
      editor.destroy();
    }
  });

  it("keeps a paste a paste when its words are moved", () => {
    const { field, editor, paste, dropAtStart } = open();
    paste("jedan dva");
    editor.commands.setTextSelection({ from: 7, to: 10 });
    dropAtStart(true);
    expect(editor.state.doc.textContent).toBe("dvajedan ");
    expect(field.whole()).toMatchObject({ source: "paste" });
    editor.destroy();
  });

  it("keeps a paste a paste under italic, bold and a link", () => {
    const { field, editor, paste } = open();
    paste("Ogledni naslov");
    editor.commands.selectAll();
    editor.commands.toggleItalic();
    editor.commands.toggleBold();
    editor.commands.setMark("link", { href: "https://example.org" });
    expect(field.whole()).toMatchObject({ source: "paste" });
    editor.destroy();
  });
});

describe("a citation in a footnote", () => {
  const cite = { type: "citation", sourceId: "00000000-0000-4000-8000-000000000901", locator: "31" } as Extract<Parameters<typeof make>[0], readonly unknown[]>[number];

  it("is kept between the words it stands among, spaces beside it included", () => {
    const content = [text("Usporedi "), cite, text(" i dalje")];
    const editor = make(content);
    expect(noteRuns(editor.state.doc)).toEqual(content);
    expect(writtenNote(editor.state.doc)).toEqual({ text: "Usporedi  i dalje", content });
    editor.destroy();
  });

  it("stays at the start of a note, and the spaces of the note's ends are cut", () => {
    const editor = make([cite, text(" vidi  ")]);
    expect(writtenNote(editor.state.doc)).toEqual({ text: "vidi", content: [cite, text(" vidi")] });
    editor.destroy();
  });

  it("keeps the fields a v5 citation adds", () => {
    const full = { ...(cite as object), locatorKind: "page", prefix: "usp.", suffix: "i dalje" } as unknown as typeof cite;
    const editor = make([full, text(" vidi")]);
    expect(noteRuns(editor.state.doc)).toEqual([full, text(" vidi")]);
    editor.destroy();
  });

  it("is no note without words of its own", () => {
    const editor = make([cite, text("  ")]);
    expect(writtenNote(editor.state.doc)).toBeNull();
    editor.destroy();
  });
});
