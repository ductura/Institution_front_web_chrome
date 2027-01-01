// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { NodeSelection, TextSelection, type Transaction } from "@tiptap/pm/state";
import { afterEach, describe, expect, it } from "vitest";

import { createEditorExtensions, isDictation, NO_OBSERVATION, sourceOfChange } from "@/editor";

import { insertDictatedPhrase } from "./insert-dictated";

const made: Editor[] = [];
afterEach(() => { made.splice(0).forEach((editor) => { const { element } = editor.options; editor.destroy(); (element as HTMLElement | null)?.remove(); }); });

function sheet(...paragraphs: string[]) {
  const element = document.createElement("div");
  document.body.append(element);
  const editor = new Editor({ element, extensions: createEditorExtensions(),
    content: { type: "doc", content: paragraphs.map((text) => ({ type: "paragraph", ...(text ? { content: [{ type: "text", text }] } : {}) })) } });
  made.push(editor);
  const seen: Transaction[] = [];
  editor.on("transaction", ({ transaction }) => { if (transaction.docChanged) seen.push(transaction); });
  const select = (from: number, to = from) => editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, from, to)));
  return { editor, seen, select, texts: () => { const out: string[] = []; editor.state.doc.forEach((node) => out.push(node.textContent)); return out; } };
}

describe("a dictated phrase in the text", () => {
  it("goes in at the cursor, apart from the word before it, and the next one after it", () => {
    const s = sheet("Pocetak", "Drugi");
    s.select(8);
    expect(insertDictatedPhrase(s.editor, "  novi tekst. ")).toBe(true);
    expect(insertDictatedPhrase(s.editor, "Još jedna.")).toBe(true);
    expect(s.texts()).toEqual(["Pocetak novi tekst. Još jedna. ", "Drugi"]);
    expect(s.editor.state.selection.empty).toBe(true);
    expect(s.editor.state.selection.from).toBe(s.texts()[0]!.length + 1);
  });

  it("puts no space at the start of a paragraph or after an opening quote", () => {
    const s = sheet("", "Kaže „");
    s.select(1);
    insertDictatedPhrase(s.editor, "Uvod.");
    expect(s.texts()[0]).toBe("Uvod. ");
    s.select(s.editor.state.doc.content.size - 1);
    insertDictatedPhrase(s.editor, "da");
    expect(s.texts()[1]).toBe("Kaže „da ");
  });

  it("never replaces what is selected when the phrase arrives, nor a selected block", () => {
    const s = sheet("Moj stari odlomak");
    s.select(1, 18);
    insertDictatedPhrase(s.editor, "novo");
    expect(s.texts()).toEqual(["Moj stari odlomak novo "]);
    s.editor.view.dispatch(s.editor.state.tr.setSelection(NodeSelection.create(s.editor.state.doc, 0)));
    insertDictatedPhrase(s.editor, "još");
    expect(s.texts().join("")).toContain("Moj stari odlomak novo ");
    expect(s.texts().join("")).toContain("još ");
  });

  it("does not take the focus from another field", () => {
    const s = sheet("Tekst");
    const field = document.createElement("input");
    document.body.append(field);
    field.focus();
    insertDictatedPhrase(s.editor, "rečenica");
    expect(document.activeElement).toBe(field);
    field.remove();
  });

  it("is recorded as input without a key, never as a paste or an unseen source; its undo is not dictation", () => {
    const s = sheet("Tekst");
    insertDictatedPhrase(s.editor, "rečenica");
    expect(s.seen).toHaveLength(1);
    expect(isDictation(s.seen[0]!)).toBe(true);
    expect(sourceOfChange(s.seen, NO_OBSERVATION)).toBe("keyless-input");
    s.editor.commands.undo();
    expect(s.seen).toHaveLength(2);
    expect(sourceOfChange([s.seen[1]!], NO_OBSERVATION)).toBe("unattributed");
  });

  it("refuses an empty phrase, a locked editor and no editor", () => {
    const s = sheet("A");
    expect(insertDictatedPhrase(s.editor, "   ")).toBe(false);
    s.editor.setEditable(false);
    expect(insertDictatedPhrase(s.editor, "x")).toBe(false);
    expect(s.texts()).toEqual(["A"]);
    expect(insertDictatedPhrase(null, "x")).toBe(false);
  });
});

describe("dictation started on a chapter heading (EF-286)", () => {
  const heading = (level: number, text: string) => ({ type: "heading", attrs: { level }, content: [{ type: "text", text }] });
  const paragraph = (text = "") => ({ type: "paragraph", ...(text ? { content: [{ type: "text", text }] } : {}) });
  function work(...content: object[]) {
    const s = sheet("x");
    s.editor.commands.setContent({ type: "doc", content });
    return s;
  }

  it("writes under the heading, at the end of its own text, and the next phrase follows there", () => {
    const s = work(heading(2, "Uvod"), paragraph("Prvo."), heading(2, "Razrada"));
    s.select(3);
    insertDictatedPhrase(s.editor, "Druga rečenica.");
    insertDictatedPhrase(s.editor, "Treća.");
    expect(s.texts()).toEqual(["Uvod", "Prvo.", "Druga rečenica. Treća. ", "Razrada"]);
  });

  it("uses the empty paragraph under the heading and leaves the title and an empty heading as they were", () => {
    const s = work(heading(1, "Naslov"), heading(2, "Uvod"), paragraph());
    s.select(s.editor.state.doc.child(0).nodeSize + 2);
    insertDictatedPhrase(s.editor, "Tekst.");
    expect(s.texts()).toEqual(["Naslov", "Uvod", "Tekst. "]);
    s.select(7);
    insertDictatedPhrase(s.editor, "rada");
    expect(s.texts()[0]).toBe("Naslov rada ");
  });
});
