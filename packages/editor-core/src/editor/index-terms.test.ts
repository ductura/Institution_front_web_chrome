// @vitest-environment jsdom
// ED-POB-131: marking terms for the index. Synthetic data only.
import { Editor } from "@tiptap/core";
import { afterEach, expect, it } from "vitest";

import { indexEntries, indexTermAt, indexTermAttrs, markIndexTerm, unmarkIndexTerm } from "./index-terms";
import { createEditorExtensionsV5 } from "./schema";

let editor: Editor;
afterEach(() => editor.destroy());

const open = (content: string) => {
  const element = document.body.appendChild(document.createElement("div"));
  editor = new Editor({ element, extensions: createEditorExtensionsV5(), content });
  return editor;
};
const range = { from: 1, to: 6 };

it("marks every whole-word occurrence, whatever its case, and lists it once with its places", () => {
  open("<p>Polis i polisa.</p><p>O <strong>po</strong>lis opet: <em>POLIS</em></p>");
  editor.view.dispatch(markIndexTerm(editor.state, range, { term: "Polis", sub: "grčki", seeAlso: " država " }, true)!);
  const [entry, ...rest] = indexEntries(editor.state.doc);
  expect(rest).toEqual([]);
  expect(entry).toMatchObject({ term: "Polis", sub: "grčki", seeAlso: "država" });
  expect(entry!.positions).toHaveLength(3);
  expect(editor.getHTML()).not.toContain('>polisa</span>');
});

it("marks only the selection without “all”, and takes it off again", () => {
  open("<p>Polis i polis.</p>");
  editor.view.dispatch(markIndexTerm(editor.state, range, { term: "Polis" }, false)!);
  expect(indexEntries(editor.state.doc)[0]!.positions).toEqual([1]);
  expect(indexTermAt(editor.state.doc, range)).toEqual({ term: "Polis" });
  editor.view.dispatch(unmarkIndexTerm(editor.state, range, false)!);
  expect(indexEntries(editor.state.doc)).toEqual([]);
});

it("takes an entry off everywhere", () => {
  open("<p>Polis i polis.</p>");
  editor.view.dispatch(markIndexTerm(editor.state, range, { term: "Polis" }, true)!);
  editor.view.dispatch(unmarkIndexTerm(editor.state, range, true)!);
  expect(indexEntries(editor.state.doc)).toEqual([]);
});

it("keeps no empty or too long field", () => {
  expect(indexTermAttrs({ term: "  " })).toBeNull();
  expect(indexTermAttrs({ term: "a".repeat(201) })).toBeNull();
  expect(indexTermAttrs({ term: "a", sub: "" })).toEqual({ term: "a" });
});
