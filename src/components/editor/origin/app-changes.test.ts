// @vitest-environment jsdom
import { Editor, getSchema } from "@tiptap/core";
import { Schema } from "@tiptap/pm/model";
import { EditorState, TextSelection, type Transaction } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { asDictation, createEditorExtensions, createEditorExtensionsV2, NO_OBSERVATION, sourceOfChange } from "@/editor";

import { citationRange, insertCitation } from "../citations/citation-document";
import { insertAcademicAtom } from "../footnotes/inline-atoms";
import { writeSource } from "../sources";
import { replaceHit, type SpellHit } from "../spelling/plugin";
import { acceptanceTransaction } from "../suggestions/accept";
import { insertChar, insertHole } from "../toolbar-menu";
import { builtIn } from "../triggers/items";
import { insertDictatedPhrase } from "../addons/dictation/insert-dictated";
import { asAppChange, originOfChange } from "./origin-tracker";

/**
 * ORIG-VRSTA-WEB: text the application itself puts in on the student's click takes the kind it declares, never
 * `unknown_input`; text the student brings without typing stays `unknown_input`. The source of each change comes from
 * the evidence pipeline (`sourceOfChange` with nothing observed: a click, no key), never passed by hand.
 * Invented text only.
 */

const kindOf = (seen: readonly Transaction[]) => originOfChange(seen, sourceOfChange(seen, NO_OBSERVATION));

function sheet(text = "Sintetični tekst rada.") {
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
    const { editor } = sheet("Sintetični tekts.");
    const hit = { pos: 12, word: "tekts" } as SpellHit;
    const tr = replaceHit(editor.state, hit, "tekst");
    expect(tr.doc.textContent).toBe("Sintetični tekst.");
    expect(kindOf([tr])).toBeNull();
  });

  it("an accepted mentor's suggestion keeps no kind (no new kind on the wire)", () => {
    const { editor } = sheet();
    const tr = acceptanceTransaction(editor.state, { from: 12, to: 17, insert: "sadržaj" }, "demo-prijedlog");
    expect(tr.doc.textContent).toBe("Sintetični sadržaj rada.");
    expect(kindOf([tr])).toBeNull();
  });

  it("a citation and its space keep no kind", () => {
    const sourceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const schema = getSchema(createEditorExtensionsV2());
    const doc = schema.nodeFromJSON({
      type: "doc",
      attrs: { sources: [{ id: sourceId, type: "book", authors: [{ kind: "organization", name: "Sintetični institut" }], year: 2026, title: "Sintetični izvor", place: "Sintetični grad", publisher: "Sintetični nakladnik" }] },
      content: [{ type: "paragraph", attrs: { nodeId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" }, content: [{ type: "text", text: "Sintetični opis." }] }],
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
    const doc = schema.node("doc", null, schema.node("paragraph", null, schema.text("Sintetični tekst")));
    const state = EditorState.create({ doc, selection: TextSelection.create(doc, 3) });
    const tr = insertAcademicAtom(state, 3, "crossReference", { targetId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" })!;
    expect(tr.doc.textContent).toContain(" ");
    expect(kindOf([tr])).toBeNull();
  });

  it("the Literatura form is citation-form, which keeps no kind (sources.ts, unchanged: asCitationForm)", () => {
    const { editor, seen } = sheet();
    expect(writeSource(editor, "(Sintetični, 2026)", null)).toBe(true);
    expect(sourceOfChange(seen, NO_OBSERVATION)).toBe("citation-form");
    expect(kindOf(seen)).toBeNull();
  });

  it("a phrase dictated in Ductura counts as typed, also while an input method composes (D-343); the record stays true", () => {
    const { editor, seen } = sheet();
    expect(insertDictatedPhrase(editor, "izgovorena rečenica")).toBe(true);
    expect(seen).toHaveLength(1);
    expect(kindOf(seen)).toBe("typed");
    expect(originOfChange(seen, "keyless-input", true)).toBe("typed");
    // DIKTAT-GOVOR-WEB-LOGIKA: in the signed record it is input without a key, as before.
    expect(sourceOfChange(seen, NO_OBSERVATION)).toBe("keyless-input");
  });

  it("a declaration of the application or of the assistant names the text before dictation does", () => {
    const { editor } = sheet();
    const tr = () => asDictation(editor.state.tr.insertText("tekst", 1));
    expect(originOfChange([asAppChange(tr(), "imported_file")], "keyless-input")).toBe("imported_file");
    expect(originOfChange([asAppChange(tr())], "keyless-input")).toBeNull();
  });
});
