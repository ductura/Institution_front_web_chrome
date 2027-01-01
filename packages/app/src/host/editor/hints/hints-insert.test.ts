// @vitest-environment jsdom
// ORIG-VRSTA-WEB: what a hint's action writes keeps no kind of origin; the source comes from the evidence pipeline
// (a click, no key), never passed by hand. Invented text.
import { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { describe, expect, it, vi } from "vitest";

import { originOfChange } from "@/components/editor/origin/origin-tracker";
import { createEditorExtensions, NO_OBSERVATION, sourceOfChange } from "@/editor";

import type { Hint } from "./hints-model";
import { insertHintPhrase, markHintedSource, replaceHinted, type Through } from "./hints-insert";

function sheet(text: string) {
  const editor = new Editor({
    element: document.createElement("div"), extensions: createEditorExtensions(""),
    content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] },
  });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  const seen: Transaction[] = [];
  editor.on("transaction", ({ transaction }) => { if (transaction.docChanged) seen.push(transaction); });
  return { editor, seen };
}
const kindOf = (seen: readonly Transaction[]) => originOfChange(seen, sourceOfChange(seen, NO_OBSERVATION));

// "Tvrdnja je očito točna." : "očito" sits at 12..17.
const TEXT = "Tvrdnja je očito točna.";
const word: Hint = { kind: "absolute", from: 12, to: 17, word: "očito", alts: ["vjerojatno"] };

describe("hint actions", () => {
  it("replace writes the alternative with no kind of origin", () => {
    const { editor, seen } = sheet(TEXT);
    expect(editor.state.doc.textBetween(12, 17)).toBe("očito");
    expect(replaceHinted(editor, word, "vjerojatno")).toBe(true);
    expect(editor.state.doc.textContent).toBe("Tvrdnja je vjerojatno točna.");
    expect(sourceOfChange(seen, NO_OBSERVATION)).toBe("unattributed");
    expect(kindOf(seen)).toBeNull();
    editor.destroy();
  });

  it("[izvor] after the place keeps no kind of origin", () => {
    const { editor, seen } = sheet(TEXT);
    expect(markHintedSource(editor, word)).toBe(true);
    expect(editor.state.doc.textContent).toBe("Tvrdnja je očito [izvor] točna.");
    expect(kindOf(seen)).toBeNull();
    editor.destroy();
  });

  it("a transition phrase before the word keeps no kind of origin", () => {
    const { editor, seen } = sheet("Prvi dio. Drugi dio.");
    const trans: Hint = { kind: "trans", from: 11, to: 16, prev: "Prvi", key: "k" };
    expect(insertHintPhrase(editor, trans, "Nadalje, …")).toBe(true);
    expect(editor.state.doc.textContent).toBe("Prvi dio. Nadalje, drugi dio.");
    expect(kindOf(seen)).toBeNull();
    editor.destroy();
  });

  it.each([
    ["replace", (e: Editor, through: Through) => replaceHinted(e, word, "vjerojatno", through)],
    ["[izvor]", (e: Editor, through: Through) => markHintedSource(e, word, through)],
    ["phrase", (e: Editor, through: Through) => insertHintPhrase(e, word, "Ipak, …", through)],
  ])("%s leaves the text as it was when no point before it can be kept (R-139)", async (_name, act) => {
    const { editor, seen } = sheet(TEXT);
    const done = vi.fn();
    act(editor, { commit: async () => ({ applied: false, message: "Nema točke." }), done });
    await Promise.resolve();
    expect(editor.state.doc.textContent).toBe(TEXT);
    expect(seen).toEqual([]);
    expect(done).toHaveBeenCalledExactlyOnceWith({ applied: false, message: "Nema točke." });
    editor.destroy();
  });

  it("control: the same replacement as a plain insert with no key is unknown_input", () => {
    const { editor, seen } = sheet(TEXT);
    editor.view.dispatch(editor.state.tr.insertText("vjerojatno", 12, 17));
    expect(kindOf(seen)).toBe("unknown_input");
    editor.destroy();
  });
});
