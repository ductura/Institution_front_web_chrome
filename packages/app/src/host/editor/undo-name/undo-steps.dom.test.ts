// @vitest-environment jsdom
// ED-POB-14: "Poništi" says what it takes back, a paste and the offer after it go back in one step, and where the text
// came from is still known after undo and redo. Invented texts only.
import { Editor } from "@tiptap/core";
import { undoDepth } from "@tiptap/pm/history";
import type { Transaction } from "@tiptap/pm/state";
import { afterEach, describe, expect, it } from "vitest";

import { createEditorExtensionsV2, EvidenceRecorder, NO_OBSERVATION, recordWithSource } from "@/editor";
import { originOfChange, OriginTracker } from "@/components/editor/origin/origin-tracker";

import { findForbiddenTerms } from "../../../../../../scripts/forbidden-terms/terms.ts";
import { startFreshHistory } from "../../../../../editor-core/src/editor/history";
import { asFindReplace } from "../../../../../editor-core/src/editor/source";
import { quotePasted, removePasted } from "../paste-what/paste-what";
import { undoSentence } from "./messages.hr";
import { nameUndo, trackUndoSteps, undoNameOf, withPaste, type UndoName } from "./undo-steps";

const PASTE = "Kišni vrt zadržava vodu.";
let editor: Editor;
let clock = 1_000_000;
afterEach(() => editor.destroy());

const mount = (text = "Uvod.") => {
  editor = new Editor({
    element: document.body.appendChild(document.createElement("div")), extensions: createEditorExtensionsV2(),
    content: { type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "00000000-0000-4000-8000-000000000001" }, content: [{ type: "text", text }] }] },
  });
  trackUndoSteps(editor);
};
const text = () => editor.state.doc.textContent;
const end = () => editor.state.doc.content.size - 1;
/** A change `after` ms after the last one; two seconds make it a step of its own. */
const send = (tr: Transaction, after = 2000) => editor.view.dispatch(tr.setTime((clock += after)));
const type = (what: string, after?: number) => send(editor.state.tr.insertText(what, end()), after);
const paste = (after?: number) => {
  const from = end();
  send(editor.state.tr.insertText(PASTE, from).setMeta("paste", true).setMeta("uiEvent", "paste"), after);
  return { from, to: from + PASTE.length };
};
const undo = () => editor.commands.undo();
const redo = () => editor.commands.redo();

describe("the name of the step \"Poništi\" takes back", () => {
  it("has none before the first change, and names each kind of change", () => {
    mount();
    expect(undoNameOf(editor)).toBeNull();
    type(" Riječ");
    expect(undoNameOf(editor)).toBe("text");
    send(editor.state.tr.delete(1, 3));
    expect(undoNameOf(editor)).toBe("delete");
    send(editor.state.tr.addMark(1, 3, editor.schema.marks.bold!.create()));
    expect(undoNameOf(editor)).toBe("format");
    send(editor.state.tr.delete(1, 2).setMeta("uiEvent", "cut"));
    expect(undoNameOf(editor)).toBe("cut");
    send(asFindReplace(editor.state.tr.insertText("x", 1, 2)));
    expect(undoNameOf(editor)).toBe("replace");
    paste();
    expect(undoNameOf(editor)).toBe("paste");
  });

  it("follows undo and redo, and forgets what a new change cut off", () => {
    mount();
    type(" a");
    paste();
    undo();
    expect(undoNameOf(editor)).toBe("text");
    undo();
    expect(undoNameOf(editor)).toBeNull();
    redo();
    redo();
    expect(undoNameOf(editor)).toBe("paste");
    undo();
    send(editor.state.tr.delete(1, 2));
    expect(undoNameOf(editor)).toBe("delete");
    undo();
    expect(undoNameOf(editor)).toBe("text");
  });

  it("calls typing with a correction typing, and a step it cannot name nothing", () => {
    mount();
    type(" ab");
    send(editor.state.tr.delete(end() - 1, end()), 50);
    expect(undoDepth(editor.state)).toBe(1);
    expect(undoNameOf(editor)).toBe("text");
    paste(50);
    expect(undoDepth(editor.state)).toBe(1);
    expect(undoNameOf(editor)).toBeNull();
  });

  it("ignores a change kept out of the history, and starts again with a fresh history", () => {
    mount();
    paste();
    send(editor.state.tr.insertText("x", 1).setMeta("addToHistory", false));
    expect(undoNameOf(editor)).toBe("paste");
    startFreshHistory(editor.view, "keep");
    expect(undoNameOf(editor)).toBeNull();
    type(" y");
    expect(undoNameOf(editor)).toBe("text");
  });

  it("stays with its step when the history lets go of the oldest ones", () => {
    mount();
    paste();
    const kinds: UndoName[] = [];
    for (let i = 0; i < 130; i += 1) {
      if (i % 3 === 0) { send(editor.state.tr.delete(1, 2)); kinds.push("delete"); }
      else { type("abc"); kinds.push("text"); }
    }
    expect(undoDepth(editor.state)).toBeLessThan(131);
    while (undoDepth(editor.state) > 0) {
      expect(undoNameOf(editor)).toBe(kinds.pop());
      undo();
    }
    expect(undoNameOf(editor)).toBeNull();
  });

  it("uses no forbidden term, middle dot or dash", () => {
    const names: UndoName[] = ["paste", "paste+quotes", "paste+lines", "paste+citation", "quotes", "lines", "citation", "stash", "note", "cut", "drop", "replace", "text", "delete", "format"];
    for (const name of names) {
      expect(findForbiddenTerms(undoSentence(name))).toEqual([]);
      expect(undoSentence(name)).toMatch(/^Poništava [^·–—]+\.$/u);
    }
  });
});

describe("a paste and the offer after it", () => {
  it("go back in one step however late the offer was taken, and come again in one", () => {
    mount();
    const range = paste();
    clock += 60_000;
    editor.view.dispatch(withPaste(editor, quotePasted(editor.state, range), "quotes"));
    expect(text()).toBe(`Uvod.„${PASTE}”`);
    expect(undoNameOf(editor)).toBe("paste+quotes");
    undo();
    expect(text()).toBe("Uvod.");
    redo();
    expect(text()).toBe(`Uvod.„${PASTE}”`);
    expect(undoNameOf(editor)).toBe("paste+quotes");
  });

  it("does not draw in what was typed before the paste or after the offer", () => {
    mount();
    type(" Prije.");
    const range = paste();
    editor.view.dispatch(withPaste(editor, quotePasted(editor.state, range), "quotes"));
    type(" Poslije.");
    expect(undoNameOf(editor)).toBe("text");
    undo();
    expect(text()).toBe(`Uvod. Prije.„${PASTE}”`);
    undo();
    expect(text()).toBe("Uvod. Prije.");
  });

  it("stay two steps when something else came between them", () => {
    mount();
    const range = paste();
    type(" Dalje.");
    editor.view.dispatch(withPaste(editor, quotePasted(editor.state, range), "quotes"));
    expect(undoNameOf(editor)).toBe("quotes");
    undo();
    expect(text()).toBe(`Uvod.${PASTE} Dalje.`);
  });

  it("brings the text back when it was set aside, before it takes the paste back", () => {
    mount();
    const range = paste();
    send(nameUndo(removePasted(editor.state, range), "stash"));
    expect(undoNameOf(editor)).toBe("stash");
    undo();
    expect(text()).toBe(`Uvod.${PASTE}`);
    undo();
    expect(text()).toBe("Uvod.");
  });

  it.each(["stash", "note"] as const)("restores a paste removed immediately by %s with its origin intact", (action) => {
    mount();
    const recorder = new EvidenceRecorder(undefined, 2);
    const origins = new OriginTracker();
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      const all = [transaction, ...appendedTransactions];
      const seen = transaction.getMeta("uiEvent") === "paste" ? { ...NO_OBSERVATION, clipboard: "paste" as const } : NO_OBSERVATION;
      const source = recordWithSource(recorder, all, seen, clock);
      if (source !== null) origins.apply(all, originOfChange(all, source), undoDepth(editor.state));
    });
    const range = paste();
    const pasted = origins.freeze().ranges;
    expect(pasted).toContainEqual({ ...range, kind: "pasted_unknown" });
    send(nameUndo(removePasted(editor.state, range), action), 50);
    recorder.close();
    expect(recorder.pendingEvents).toBe(2);
    expect(text()).toBe("Uvod.");
    expect(undoNameOf(editor)).toBe(action);
    undo();
    expect(text()).toBe(`Uvod.${PASTE}`);
    expect(origins.freeze().ranges).toEqual(pasted);
    expect(undoNameOf(editor)).toBe("paste");
    undo();
    expect(text()).toBe("Uvod.");
    redo();
    expect(text()).toBe(`Uvod.${PASTE}`);
    expect(origins.freeze().ranges).toEqual(pasted);
    redo();
    expect(text()).toBe("Uvod.");
    expect(undoNameOf(editor)).toBe(action);
    expect(recorder.intact).toBe(true);
  });

  it("keeps where the text came from through undo and redo", () => {
    mount();
    const origins = new OriginTracker();
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      const all = [transaction, ...appendedTransactions];
      const source = transaction.getMeta("uiEvent") === "paste" ? "paste" : "unattributed";
      origins.apply(all, originOfChange(all, source), undoDepth(editor.state));
    });
    const range = paste();
    const kinds = () => origins.freeze().ranges.filter(({ kind }) => kind !== null).map(({ from, to, kind }) => [editor.state.doc.textBetween(from, to), kind]);
    editor.view.dispatch(withPaste(editor, quotePasted(editor.state, range), "quotes"));
    const after = kinds();
    expect(after).toEqual([[PASTE, "pasted_unknown"]]);
    undo();
    expect(kinds()).toEqual([]);
    redo();
    expect(kinds()).toEqual(after);
  });
});
