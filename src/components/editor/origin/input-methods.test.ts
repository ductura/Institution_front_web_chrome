import { Editor } from "@tiptap/core";
import { undoDepth } from "@tiptap/pm/history";
import { EditorState, type Transaction } from "@tiptap/pm/state";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { OriginSegment } from "@/client/origin-segments";
import { createEditorExtensions, NODE_ID_ATTRIBUTE, SourceObserver, sourceOfChange, tiptapToCanonical } from "@/editor";

import { CompositionWatch } from "./composition-watch";
import { canonicalTextBlocks, originOfChange, OriginTracker } from "./origin-tracker";

/**
 * WEB-PODRIJETLO-UNOSA (DAN-1624): what kind of origin the completed change of
 * each allowed way of input takes, through the whole path the sheet uses
 * (`LocalDocument`): the source observer, the composition watch, the evidence
 * source and the origin tracker. Events are handed to the plugins as the
 * browser would, one task at a time; only trusted events count. Invented text only.
 */

const BLOCK = "cccccccc-0000-4000-8000-cccccccccccc";
const START = "Ogledni uvod ";

type Fake = Record<string, unknown> & { isTrusted: boolean };

function writing(withWatch = true) {
  const editor = new Editor({
    element: null,
    extensions: createEditorExtensions(),
    content: { type: "doc", content: [{ type: "paragraph", attrs: { [NODE_ID_ATTRIBUTE]: BLOCK }, content: [{ type: "text", text: START }] }] },
  });
  let state = EditorState.create({ schema: editor.schema, doc: editor.state.doc, plugins: editor.extensionManager.plugins });
  const observer = new SourceObserver();
  const watch = new CompositionWatch();
  const tracker = new OriginTracker();
  const kinds: (string | null)[] = [];

  /** One DOM event to both plugins, the observer first (its priority), as ProseMirror asks them. */
  const fire = (type: string, init: Fake): void => {
    const event = { type, preventDefault: vi.fn(), ...init };
    for (const plugin of [observer.plugin, watch.plugin]) {
      const props = plugin.props as { handleKeyDown?: (v: null, e: unknown) => boolean; handleDOMEvents?: Record<string, (v: null, e: unknown) => boolean> };
      const handler = type === "keydown" ? props.handleKeyDown : props.handleDOMEvents?.[type];
      if (handler) expect(handler.call(plugin, null, event)).toBe(false);
    }
    expect(event.preventDefault).not.toHaveBeenCalled();
  };

  /** The change ProseMirror applies from the DOM in the same task: through the path of `LocalDocument`. */
  const apply = (build: (current: EditorState) => Transaction): void => {
    const result = state.applyTransaction(build(state));
    state = result.state;
    const all = result.transactions;
    const seen = observer.take(all);
    const source = sourceOfChange(all, seen);
    const kind = originOfChange(all, source, withWatch ? watch.composed(seen) : seen.composing);
    kinds.push(kind);
    tracker.apply(all, kind, undoDepth(state));
  };

  const endOfBlock = (): number => state.doc.firstChild!.nodeSize - 1;
  /** Replaces the last `length` characters of the block (a composition's earlier step) with `text`. */
  const replaceTail = (length: number, text: string) => apply((current) => current.tr.insertText(text, endOfBlock() - length, endOfBlock()));
  const append = (text: string) => apply((current) => current.tr.insertText(text, endOfBlock()));
  const endTask = (): void => { vi.advanceTimersByTime(1); };

  const text = (): string => state.doc.textContent;
  const segments = (): OriginSegment[] => {
    const canonical = tiptapToCanonical(state.doc.toJSON() as Parameters<typeof tiptapToCanonical>[0]);
    if (!canonical.ok) throw new Error("test document is not canonical");
    return tracker.segmentsFor(canonicalTextBlocks(canonical.doc));
  };
  /** The kind of each run of the block after the start text, as [text, kind]. */
  const runs = (): [string, string][] => {
    const chars = Array.from(text());
    return segments().map((s) => [chars.slice(s.start, s.end).join(""), s.kind]);
  };

  /** A key typed on a keyboard (a real one or an on-screen keyboard that sends keys). */
  const typeKey = (key: string): void => {
    fire("keydown", { isTrusted: true, key, isComposing: false });
    fire("beforeinput", { isTrusted: true, inputType: "insertText", data: key });
    append(key);
    endTask();
  };

  /** Input without a key: dictation or a voice or switch tool that inserts the text directly. */
  const keyless = (data: string, isTrusted = true): void => {
    fire("beforeinput", { isTrusted, inputType: "insertText", data });
    append(data);
    endTask();
  };

  /**
   * An IME composition in steps, each in its own task: the first step with the
   * compositionstart, the last with the compositionend after its text (Chromium).
   */
  const compose = (steps: readonly string[], isTrusted = true): void => {
    let shown = 0;
    steps.forEach((step, index) => {
      if (index === 0) fire("compositionstart", { isTrusted, data: "" });
      else fire("keydown", { isTrusted, key: "Process", isComposing: true });
      fire("beforeinput", { isTrusted, inputType: "insertCompositionText", data: step });
      replaceTail(shown, step);
      shown = step.length;
      if (index === steps.length - 1) fire("compositionend", { isTrusted, data: step });
      endTask();
    });
  };

  return { fire, apply, append, typeKey, keyless, compose, endTask, text, runs, kinds, watch };
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe("origin of a completed change, by way of input (WEB-PODRIJETLO-UNOSA)", () => {
  it("keys typed on a keyboard, a real or an on-screen one that sends keys, are typed", () => {
    const w = writing();
    for (const key of "Rad") w.typeKey(key);
    expect(w.text()).toBe(`${START}Rad`);
    expect(w.runs()).toEqual([["Rad", "typed"]]);
  });

  it("a multi-step IME composition is typed as a whole once completed, and its committed text is kept exactly", () => {
    const w = writing();
    w.compose(["k", "ka", "かん", "かんじ", "漢字"]);
    expect(w.text()).toBe(`${START}漢字`);
    expect(w.kinds).toEqual(["typed", "typed", "typed", "typed", "typed"]);
    expect(w.runs()).toEqual([["漢字", "typed"]]);
  });

  it("regression: without the watch only the first step of the same composition was typed and the committed word was not", () => {
    const w = writing(false);
    w.compose(["k", "ka", "かん", "かんじ", "漢字"]);
    expect(w.text()).toBe(`${START}漢字`);
    expect(w.kinds).toEqual(["typed", "unknown_input", "unknown_input", "unknown_input", "unknown_input"]);
    expect(w.runs()).toEqual([["漢字", "unknown_input"]]);
  });

  it("a dead key composed in one task (č, ć) is typed, and typing after a composition stays typed", () => {
    const w = writing();
    w.compose(["ć"]);
    for (const key of "e") w.typeKey(key);
    w.compose(["n", "ni", "niz"]);
    w.typeKey("!");
    expect(w.text()).toBe(`${START}ćeniz!`);
    expect(w.runs()).toEqual([["ćeniz!", "typed"]]);
  });

  it("dictation without a key stays unknown_input, a neutral mark, and its text is kept whole", () => {
    const w = writing();
    w.typeKey("A");
    w.keyless(" ogledni diktat");
    expect(w.text()).toBe(`${START}A ogledni diktat`);
    expect(w.runs()).toEqual([["A", "typed"], [" ogledni diktat", "unknown_input"]]);
  });

  it("untrusted composition events open nothing: a script's composition is never typed", () => {
    const w = writing();
    w.compose(["x", "xy"], false);
    expect(w.watch.composing).toBe(false);
    expect(w.text()).toBe(`${START}xy`);
    expect(w.runs()).toEqual([["xy", "unknown_input"]]);
  });

  it("an untrusted compositionstart does not make trusted input without a key typed", () => {
    const w = writing();
    w.fire("compositionstart", { isTrusted: false, data: "" });
    w.fire("beforeinput", { isTrusted: true, inputType: "insertCompositionText", data: "zz" });
    w.append("zz");
    w.endTask();
    expect(w.runs()).toEqual([["zz", "unknown_input"]]);
  });

  it("a program's insert while a trusted composition is open stays unknown_input", () => {
    const w = writing();
    w.fire("compositionstart", { isTrusted: true, data: "" });
    w.fire("beforeinput", { isTrusted: true, inputType: "insertCompositionText", data: "ka" });
    w.append("ka");
    w.endTask();
    // No trusted input of its own behind it: the source is unattributed.
    w.append(" umetnuo program");
    w.endTask();
    expect(w.runs()).toEqual([["ka", "typed"], [" umetnuo program", "unknown_input"]]);
  });

  it("insertText without a key inside an open composition is not a composition step", () => {
    const w = writing();
    w.fire("compositionstart", { isTrusted: true, data: "" });
    w.endTask();
    w.keyless("diktat");
    expect(w.runs()).toEqual([["diktat", "unknown_input"]]);
  });

  it("a composition that never ended closes on the next key outside it, and on blur", () => {
    for (const close of ["key", "blur"] as const) {
      const w = writing();
      w.fire("compositionstart", { isTrusted: true, data: "" });
      w.endTask();
      if (close === "key") w.fire("keydown", { isTrusted: true, key: "Shift", isComposing: false });
      else w.fire("blur", { isTrusted: false });
      w.endTask();
      w.fire("beforeinput", { isTrusted: true, inputType: "insertCompositionText", data: "ne" });
      w.append("ne");
      w.endTask();
      expect(w.runs(), close).toEqual([["ne", "unknown_input"]]);
    }
  });

  it("after a completed composition, input without a key is no longer typed", () => {
    const w = writing();
    w.compose(["ka", "かな"]);
    w.keyless(" diktat");
    w.fire("beforeinput", { isTrusted: true, inputType: "insertCompositionText", data: "x" });
    w.append("x");
    w.endTask();
    expect(w.runs()).toEqual([["かな", "typed"], [" diktatx", "unknown_input"]]);
  });

  it("the watch keeps no text, key or time: only two booleans and the timers' flags", () => {
    const w = writing();
    w.fire("compositionstart", { isTrusted: true, data: "" });
    w.fire("beforeinput", { isTrusted: true, inputType: "insertCompositionText", data: "tajna" });
    w.fire("keydown", { isTrusted: true, key: "Process", isComposing: true });
    w.fire("compositionend", { isTrusted: true, data: "tajna" });
    const kept = Object.entries(w.watch).filter(([name]) => name !== "plugin" && name !== "extension");
    expect(kept.length).toBeGreaterThan(0);
    for (const [, value] of kept) expect(typeof value).toBe("boolean");
    expect(JSON.stringify(kept)).not.toContain("tajna");
  });
});
