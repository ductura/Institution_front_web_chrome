// @vitest-environment jsdom
// An index entry survives the browser changing the text across its edge by itself. Synthetic data only.
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { validateDocumentV5 } from "../document/document/validate-v4";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV5, tiptapToCanonicalV5 } from "./interop-v4";
import { createEditorExtensionsV5 } from "./schema";

const FULL = { type: "indexTerm", term: "Pojam", sub: "Niži", see: "Drugi", seeAlso: "Treći" };

function open(mark: object) {
  const validated = validateDocumentV5({ schemaVersion: 5, sources: [], nodes: [{
    type: "paragraph", id: "00000000-0000-4000-8000-000000000001",
    children: [{ type: "text", text: "Ovo je ", marks: [] }, { type: "text", text: "pojam", marks: [mark] }, { type: "text", text: " u tekstu", marks: [] }],
  }] });
  if (!validated.ok) throw new Error(JSON.stringify(validated.errors));
  const element = document.body.appendChild(document.createElement("div"));
  return new Editor({ element, extensions: createEditorExtensionsV5(), enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV5(validated.doc) as object });
}

/** What the browser leaves in the DOM, then what ProseMirror reads back from it. */
function changedByBrowser(editor: Editor, inside: string, after: string) {
  const span = editor.view.dom.querySelector("span[data-index-mark]")!;
  (span.nextSibling as Text).data = after;
  (span.firstChild as Text).data = inside;
  (editor.view as unknown as { domObserver: { flush(): void } }).domObserver.flush();
  const result = tiptapToCanonicalV5(editor.getJSON());
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  editor.destroy();
  return (result.doc.nodes[0] as { children: unknown }).children;
}

describe.each([["with its words", FULL], ["bare", { type: "indexTerm" }]])("an index entry %s", (_name, mark) => {
  it.each([
    ["a selection the browser deletes", "po", "tekstu", [{ type: "text", text: "po", marks: [mark] }, { type: "text", text: "tekstu", marks: [] }]],
    // The typed letter is past the end of the entry, which does not grow (inclusive: false).
    ["a composition over a selection", "poš", "tekstu", [{ type: "text", text: "po", marks: [mark] }, { type: "text", text: "štekstu", marks: [] }]],
  ])("stays on the rest of its word after %s", (_how, inside, after, expected) => {
    const kept = changedByBrowser(open(mark), inside, after) as { text: string; marks: unknown[] }[];
    expect(kept.slice(1)).toEqual(expected);
  });
});

it("an index entry with words no document takes is not read from HTML", () => {
  const editor = open(FULL);
  editor.commands.setContent('<p><span data-index-mark="" data-index-term="  ">Tekst</span></p>');
  expect(editor.getHTML()).not.toContain("data-index");
  editor.destroy();
});
