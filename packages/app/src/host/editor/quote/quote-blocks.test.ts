// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { NO_OBSERVATION, sourceOfChange } from "@/editor";
import { originOfChange } from "../../../../../../src/components/editor/origin/origin-tracker";
import { holePlaces } from "../marks/marks-model";

import { createEditorExtensionsV3 } from "../../../../../editor-core/src/editor/schema";
import { insertReviewHeader, quoteWordsAtCaret } from "./quote-blocks.ts";

const quote = (text: string) => ({ type: "quote", content: [{ type: "text", text }] });
const make = (content: object[]) => new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(), content: { type: "doc", content } });

describe("ED-NOV-19", () => {
  it("counts the words of all neighbouring quote paragraphs", () => {
    const editor = make([quote("jedan dva"), quote("tri"), { type: "paragraph" }]);
    editor.commands.setTextSelection(2);
    expect(quoteWordsAtCaret(editor)).toBe(3);
    editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    expect(quoteWordsAtCaret(editor)).toBe(0);
    editor.destroy();
  });

  it("marks the header as put in by the app and every field as one to fill in", () => {
    const editor = make([{ type: "paragraph" }]);
    const seen: Parameters<typeof sourceOfChange>[0][number][] = [];
    editor.on("transaction", ({ transaction }) => { if (transaction.docChanged) seen.push(transaction); });
    insertReviewHeader(editor);
    expect(originOfChange(seen, sourceOfChange(seen, NO_OBSERVATION))).toBeNull();
    expect(holePlaces(editor.state.doc)).toHaveLength(5);
    editor.destroy();
  });

  it("inserts the five fields of a book review header", () => {
    const editor = make([{ type: "paragraph" }]);
    expect(insertReviewHeader(editor)).toBe(true);
    const text = editor.state.doc.textContent;
    for (const label of ["Autor", "Naslov", "Izdavač", "Godina", "Broj stranica"]) expect(text).toContain(label);
    editor.destroy();
  });
});
