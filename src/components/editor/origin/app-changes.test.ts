// @vitest-environment jsdom
import { Editor, getSchema } from "@tiptap/core";
import { Schema } from "@tiptap/pm/model";
import { EditorState, TextSelection, type Transaction } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { createEditorExtensions, createEditorExtensionsV2, NO_OBSERVATION, sourceOfChange } from "@/editor";

import { citationRange, insertCitation } from "../citations/citation-document";
import { insertAcademicAtom } from "../footnotes/inline-atoms";
import { writeSource } from "../sources";
import { replaceHit, type SpellHit } from "../spelling/plugin";
import { acceptanceTransaction } from "../suggestions/accept";
import { insertChar, insertHole } from "../toolbar-menu";
import { builtIn } from "../triggers/items";
import { insertDictatedPhrase } from "../../../../packages/app/src/host/editor/toolbar/StudentToolbar";
import { originOfChange } from "./origin-tracker";

/**
 * ORIG-VRSTA-WEB: text the application itself puts in on the student's click takes the kind it declares, never
 * `unknown_input`; text the student brings without typing stays `unknown_input`. The source of each change comes from
 * the evidence pipeline (`sourceOfChange` with nothing observed: a click, no key), never passed by hand.
 * Invented text only.
 */

const kindOf = (seen: readonly Transaction[]) => originOfChange(seen, sourceOfChange(seen, NO_OBSERVATION));

function sheet(text = "Izmišljeni tekst rada.") {
  const editor = new Editor({
    element: null, extensions: createEditorExtensions(""),
    content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] },
  });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  // Unmounted, the editor says it is not editable; read it as a writable one (as in toolbar-menu.test.ts).
  Object.defineProperty(editor, "isEditable", { get: () => true, configurable: true });
  Object.defineProperty(editor, "isDestroyed", { get: () => false, configurable: true });
  const seen: Transaction[] = [];
  editor.on("transaction", ({ transaction }) => { if (transaction.docChanged) seen.push(transaction); });
  return { editor, seen };
}

describe("ORIG-VRSTA-WEB: text the application puts in", () => {
  it("a plain insert with no key is unknown_input (the control every row below is measured against)", () => {
    const { editor, seen } = sheet();
    editor.view.dispatch(editor.state.tr.insertText("Tuđi tekst", 1));
    expect(sourceOfChange(seen, NO_OBSERVATION)).toBe("unattributed");
    expect(kindOf(seen)).toBe("unknown_input");
  });

  it("a trigger's placeholder ([?], [izvor]) keeps no kind", () => {
    for (const id of ["provjera", "izvor"] as const) {
      const { editor, seen } = sheet();
      expect(builtIn[id](editor.chain()).run()).toBe(true);
      expect(seen).toHaveLength(1);
      expect(kindOf(seen)).toBeNull();
    }
  });

  it("a character or a [?] from the toolbar menu keeps no kind", () => {
    for (const insert of [(e: Editor) => insertChar(e as never, "§"), (e: Editor) => insertHole(e as never)]) {
      const { editor, seen } = sheet();
      expect(insert(editor)).toBe(true);
      expect(seen).toHaveLength(1);
      expect(kindOf(seen)).toBeNull();
    }
  });

  it("a spelling fix chosen from the dictionary keeps no kind", () => {
    const { editor } = sheet("Izmišljeni tekts.");
    const hit = { pos: 12, word: "tekts" } as SpellHit;
    const tr = replaceHit(editor.state, hit, "tekst");
    expect(tr.doc.textContent).toBe("Izmišljeni tekst.");
    expect(kindOf([tr])).toBeNull();
  });

  it("an accepted mentor's suggestion keeps no kind (no new kind on the wire)", () => {
    const { editor } = sheet();
    const tr = acceptanceTransaction(editor.state, { from: 12, to: 17, insert: "sadržaj" }, "demo-prijedlog");
    expect(tr.doc.textContent).toBe("Izmišljeni sadržaj rada.");
    expect(kindOf([tr])).toBeNull();
  });

  it("a citation and its space keep no kind", () => {
    const sourceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const schema = getSchema(createEditorExtensionsV2());
    const doc = schema.nodeFromJSON({
      type: "doc",
      attrs: { sources: [{ id: sourceId, type: "book", authors: [{ kind: "organization", name: "Izmišljeni institut" }], year: 2026, title: "Izmišljeni izvor", place: "Izmišljeni grad", publisher: "Izmišljeni nakladnik" }] },
      content: [{ type: "paragraph", attrs: { nodeId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" }, content: [{ type: "text", text: "Izmišljeni opis." }] }],
    });
    const state = EditorState.create({ doc, selection: TextSelection.create(doc, 1, 10) });
    const tr = insertCitation(state, citationRange(state)!, sourceId, "14")!;
    expect(tr).not.toBeNull();
    expect(kindOf([tr])).toBeNull();
  });

  it("a cross reference and the space after it keep no kind", () => {
    const schema = new Schema({ nodes: {
      doc: { content: "block+" }, paragraph: { group: "block", content: "inline*" }, text: { group: "inline" },
      footnote: { inline: true, atom: true, group: "inline", attrs: { text: {} } },
      crossReference: { inline: true, atom: true, group: "inline", attrs: { targetId: {} } },
    } });
    const doc = schema.node("doc", null, schema.node("paragraph", null, schema.text("Izmišljeni tekst")));
    const state = EditorState.create({ doc, selection: TextSelection.create(doc, 3) });
    const tr = insertAcademicAtom(state, 3, "crossReference", { targetId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" })!;
    expect(tr.doc.textContent).toContain(" ");
    expect(kindOf([tr])).toBeNull();
  });

  it("the Literatura form is citation-form, which keeps no kind (sources.ts, unchanged: CITATION_FORM_META)", () => {
    const { editor, seen } = sheet();
    expect(writeSource(editor, "(Izmišljeni, 2026)", null)).toBe(true);
    expect(sourceOfChange(seen, NO_OBSERVATION)).toBe("citation-form");
    expect(kindOf(seen)).toBeNull();
  });

  it("dictation stays unknown_input: the student's words, not typed (owner's exceptions are four)", () => {
    const { editor, seen } = sheet();
    expect(insertDictatedPhrase(editor, "izgovorena rečenica")).toBe(true);
    expect(seen).toHaveLength(1);
    expect(kindOf(seen)).toBe("unknown_input");
  });
});
