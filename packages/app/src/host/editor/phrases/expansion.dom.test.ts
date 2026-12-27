// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { undoDepth } from "@tiptap/pm/history";
import { Plugin } from "@tiptap/pm/state";
import { afterEach, expect, it, vi } from "vitest";

import { claimDevice, forgetPersonOnDevice } from "@/client/device-forget";
import { toWire } from "@/client/origin-segments";
import { canonicalTextBlocks, originOfChange, OriginTracker } from "@/components/editor/origin/origin-tracker";
import { createEditorExtensionsV4, SourceObserver, sourceOfChange, tiptapToCanonicalV4 } from "@/editor";
import { expansionPlugin, readExpansions, saveExpansions } from "./expansion";

const scope = "a".repeat(64), other = "b".repeat(64);
const pair = { shortcut: "npk", phrase: "Ogledna vlastita rečenica." };
let editor: Editor;
afterEach(() => { editor?.destroy(); localStorage.clear(); });

function setup(text = "npk", type = "paragraph") {
  claimDevice(scope);
  expect(saveExpansions(scope, [pair])).toBe(true);
  const observer = new SourceObserver();
  const plugin = expansionPlugin(scope);
  editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [{ type, attrs: { nodeId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2" }, content: [{ type: "text", text }] }] } });
  editor.registerPlugin(plugin);
  editor.commands.setTextSelection(text.length + 1);
  const tracker = new OriginTracker();
  const sources: string[] = [];
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    if (!transaction.docChanged) return;
    const all = [transaction, ...appendedTransactions];
    const source = sourceOfChange(all, observer.take(all));
    sources.push(source);
    tracker.apply(all, originOfChange(all, source), undoDepth(editor.state));
  });
  const input = (data = " ", extras: Partial<InputEvent> = {}) => {
    const event = { type: "beforeinput", target: editor.view.dom, inputType: "insertText", isTrusted: true, cancelable: true,
      data, preventDefault: vi.fn(), ...extras } as unknown as InputEvent;
    observer.plugin.props.handleKeyDown!.call(observer.plugin, editor.view, { isTrusted: true, key: data } as KeyboardEvent);
    observer.plugin.props.handleDOMEvents!.beforeinput!.call(observer.plugin, editor.view, event);
    return plugin.props.handleDOMEvents!.beforeinput!.call(plugin, editor.view, event);
  };
  return { input, sources, tracker };
}

it("records only the typed shortcut as typing, inserts a personal phrase and undoes that step alone", () => {
  const { input, sources, tracker } = setup("np");
  expect(input("k")).toBe(false);
  editor.view.dispatch(editor.state.tr.insertText("k"));
  const preventDefault = vi.fn();
  expect(input(" ", { preventDefault })).toBe(true);
  expect(preventDefault).toHaveBeenCalledTimes(1);
  expect(sources).toEqual(["editor", "unattributed"]);
  expect(editor.state.doc.textContent).toBe(pair.phrase + " ");
  const canonical = tiptapToCanonicalV4(editor.getJSON());
  if (!canonical.ok) throw new Error("invalid document");
  expect(tracker.segmentsFor(canonicalTextBlocks(canonical.doc)).map(toWire)).toEqual([
    expect.objectContaining({ kind: "pasted_unknown", unknownInput: true, start: 0, end: pair.phrase.length + 1 }),
  ]);
  editor.view.dispatch(editor.state.tr.insertText("x"));
  editor.commands.undo();
  expect(editor.state.doc.textContent).toBe(pair.phrase + " ");
  editor.commands.undo();
  expect(editor.state.doc.textContent).toBe("npk");
  editor.commands.redo();
  expect(editor.state.doc.textContent).toBe(pair.phrase + " ");
});

it("leaves the typed space to the browser if a filter rejects the replacement", () => {
  const { input, sources } = setup();
  const preventDefault = vi.fn();
  const filter = vi.fn((text: string) => text !== pair.phrase + " ");
  editor.registerPlugin(new Plugin({
    filterTransaction: (tr) => !tr.docChanged || filter(tr.doc.textContent),
  }));
  const before = editor.state.doc;
  expect(input(" ", { preventDefault })).toBe(false);
  expect(filter).toHaveBeenCalledWith(pair.phrase + " ");
  expect(preventDefault).not.toHaveBeenCalled();
  expect(editor.state.doc).toBe(before);
  expect(undoDepth(editor.state)).toBe(0);
  expect(sources).toEqual([]);

  // jsdom does not perform native text entry. Feed the pending space through
  // the normal typing path without another keydown or beforeinput.
  editor.view.dispatch(editor.state.tr.insertText(" "));
  expect(editor.state.doc.textContent).toBe("npk ");
  expect(sources).toEqual(["editor"]);
  expect(editor.commands.undo()).toBe(true);
  expect(editor.state.doc.eq(before)).toBe(true);
});

it("leaves composition, paste, drop, synthetic input, a selection and read-only work alone", () => {
  const { input } = setup();
  for (const inputType of ["insertCompositionText", "insertFromPaste", "insertFromDrop", "insertReplacementText"]) {
    expect(input(" ", { inputType })).toBe(false);
  }
  expect(input(" ", { isComposing: true })).toBe(false);
  expect(input(" ", { isTrusted: false })).toBe(false);
  editor.commands.setTextSelection({ from: 1, to: 4 });
  expect(input()).toBe(false);
  editor.commands.setTextSelection(4);
  editor.setEditable(false);
  expect(input()).toBe(false);
  expect(editor.state.doc.textContent).toBe("npk");
});

it("leaves a code block alone", () => {
  const { input } = setup("npk", "codeBlock");
  expect(editor.state.selection.$from.parent.type.spec.code).toBe(true);
  expect(input()).toBe(false);
});

it.each(["anpk", "/npk", "npkduže"])("leaves a partial match alone in %s", (text) => {
  const { input } = setup(text);
  editor.commands.setTextSelection(text.indexOf("npk") + 4);
  expect(input()).toBe(false);
});

it("keeps replacements only for their owner and refuses stale writes across sign-in", () => {
  const { input } = setup();
  forgetPersonOnDevice();
  claimDevice(other);
  expect(readExpansions(other)).toEqual([]);
  expect(saveExpansions(scope, [])).toBe(false);
  expect(input()).toBe(false);
  claimDevice(scope);
  expect(readExpansions(scope)).toEqual([pair]);
});

it("does not replace a shortcut partly inside a link", () => {
  const { input } = setup();
  const link = editor.schema.marks.link!.create({ href: "https://example.org/" });
  editor.view.dispatch(editor.state.tr.addMark(1, 2, link));
  expect(input()).toBe(false);
  expect(editor.state.doc.textContent).toBe("npk");
});

it("reloads changed pairs and inserts literal text, never HTML", () => {
  const { input } = setup();
  saveExpansions(scope, []);
  expect(input()).toBe(false);
  saveExpansions(scope, [{ shortcut: "npk", phrase: "<b>Primjer</b>" }]);
  expect(input()).toBe(true);
  expect(editor.state.doc.textContent).toBe("<b>Primjer</b> ");
  editor.commands.undo();
  saveExpansions(scope, []);
  expect(input()).toBe(false);
});
