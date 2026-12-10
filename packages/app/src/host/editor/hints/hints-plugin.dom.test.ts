// @vitest-environment jsdom
// PERF-4: a typed key only maps the hints; the full pass runs after the typing pauses.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { EditorView } from "@tiptap/pm/view";

import { HINT_KINDS, findHints } from "./hints-model";
import { KEY, RECOMPUTE_MS, REFRESH, hintsPlugin, type Read } from "./hints-plugin";

const schema = new Schema({
  nodes: {
    doc: { content: "block+", toDOM: () => ["div", 0] },
    paragraph: { content: "inline*", group: "block", toDOM: () => ["p", 0] },
    text: { group: "inline" },
  },
});
const read = (): Read => ({ enabled: new Set(HINT_KINDS), glossary: [], transOk: new Set() });

describe("hints plugin typing cost", () => {
  let view: EditorView | undefined;
  let calls = 0;
  beforeEach(() => { vi.useFakeTimers(); calls = 0; });
  afterEach(() => { view?.destroy(); view = undefined; vi.useRealTimers(); });

  const mount = (text: string) => {
    const doc = schema.node("doc", null, [schema.node("paragraph", null, [schema.text(text)])]);
    const plugin = hintsPlugin(() => { calls += 1; return read(); }, () => true);
    view = new EditorView(document.createElement("div"), { state: EditorState.create({ doc, plugins: [plugin] }) });
    return view;
  };
  const decoCount = (v: EditorView) => KEY.getState(v.state)?.set.find().length ?? 0;

  it("does not rerun the hints on a text change, and matches a fresh pass after the pause", () => {
    const v = mount("Ovo je naravno vrlo jednostavna rečenica koja ima dosta riječi u sebi.");
    expect(calls).toBe(1);
    v.dispatch(v.state.tr.insertText(" Još jedna.", v.state.doc.content.size - 1));
    expect(calls).toBe(1);
    expect(KEY.getState(v.state)?.stale).toBe(true);
    vi.advanceTimersByTime(RECOMPUTE_MS - 1);
    expect(calls).toBe(1);
    vi.advanceTimersByTime(1);
    expect(calls).toBe(2);
    const state = KEY.getState(v.state);
    expect(state?.stale).toBe(false);
    const fresh = findHints(v.state.doc, read());
    expect(state?.hints).toEqual(fresh);
    expect(decoCount(v)).toBe(fresh.length);
  });

  it("restarts the wait on each change and recomputes once", () => {
    const v = mount("Prva rečenica.");
    for (let i = 0; i < 3; i++) {
      v.dispatch(v.state.tr.insertText("a", 2));
      vi.advanceTimersByTime(RECOMPUTE_MS - 50);
    }
    expect(calls).toBe(1);
    vi.advanceTimersByTime(50);
    expect(calls).toBe(2);
  });

  it("keeps hint positions mapped before the pass and refreshes on the REFRESH meta", () => {
    const v = mount("Ovo je naravno važno.");
    const before = KEY.getState(v.state)?.hints ?? [];
    v.dispatch(v.state.tr.insertText("XX", 1));
    const mapped = KEY.getState(v.state)?.hints ?? [];
    expect(mapped.map((h) => h.from)).toEqual(before.map((h) => h.from + 2));
    v.dispatch(v.state.tr.setMeta(REFRESH, true));
    expect(calls).toBe(2);
  });

  it("moves the hint list through several edits only when it is read, to the same positions as moving it at once", () => {
    const v = mount("Ovo je naravno važno. Ovo je također naravno jasno.");
    const before = KEY.getState(v.state)?.hints ?? [];
    expect(before.length).toBeGreaterThan(0);
    for (const ch of ["a", "b", "c"]) v.dispatch(v.state.tr.insertText(ch, 1));
    v.dispatch(v.state.tr.insertText("Z", v.state.doc.content.size - 1));
    expect(calls).toBe(1);
    const state = KEY.getState(v.state);
    expect(state?.hints.map((h) => [h.from, h.to])).toEqual(before.map((h) => [h.from + 3, h.to + 3]));
    expect(state?.hints).toBe(state?.hints);
    expect(state?.set.find().map((d) => d.from)).toEqual(before.map((h) => h.from + 3));
  });

  it("clears the pending timer when the view is destroyed", () => {
    const v = mount("Prva rečenica.");
    v.dispatch(v.state.tr.insertText("a", 2));
    v.destroy();
    vi.advanceTimersByTime(RECOMPUTE_MS * 2);
    expect(calls).toBe(1);
    view = undefined;
  });
});
