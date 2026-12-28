// @vitest-environment node
// The listing decorations are kept in plugin state: plain typing outside a code block only moves them, every other edit rebuilds them.
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { beforeAll, describe, expect, it } from "vitest";

import { codeViewKey, codeViewPlugin, highlightDecorations } from "./code-view";

import { loadHighlightEngine } from "./highlight";

const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { group: "block", content: "text*" },
    codeBlock: { group: "block", content: "text*", code: true, attrs: { language: { default: null } } },
    text: {},
  },
});
const p = (t: string) => schema.node("paragraph", null, t ? [schema.text(t)] : []);
const code = (t: string) => schema.node("codeBlock", { language: "javascript" }, [schema.text(t)]);
const stateOf = () => EditorState.create({ doc: schema.node("doc", null, [p("Prvi"), code("let a = 1;"), p("Treći"), code("let b = 2;")]), plugins: [codeViewPlugin(() => undefined)] });
const shape = (set: ReturnType<typeof highlightDecorations> | undefined) => (set?.find() ?? []).map((d) => [d.from, d.to, JSON.stringify(d.spec)]).sort();

beforeAll(loadHighlightEngine);

describe("code block decorations in plugin state", () => {
  it("equal a fresh pass after typing outside a code block, inside one, and after a split", () => {
    let state = stateOf();
    expect(shape(codeViewKey.getState(state))).toEqual(shape(highlightDecorations(state.doc)));
    state = state.apply(state.tr.insertText("x", 2));
    expect(shape(codeViewKey.getState(state))).toEqual(shape(highlightDecorations(state.doc)));
    state = state.apply(state.tr.insertText("// ", state.doc.child(0).nodeSize + 2));
    expect(shape(codeViewKey.getState(state))).toEqual(shape(highlightDecorations(state.doc)));
    state = state.apply(state.tr.split(2));
    expect(shape(codeViewKey.getState(state))).toEqual(shape(highlightDecorations(state.doc)));
    state = state.apply(state.tr.delete(0, state.doc.child(0).nodeSize + state.doc.child(1).nodeSize));
    expect(shape(codeViewKey.getState(state))).toEqual(shape(highlightDecorations(state.doc)));
  });

  it("numbers the listings again when a code block above comes or goes", () => {
    let state = stateOf();
    const listings = () => (codeViewKey.getState(state)?.find() ?? []).map((d) => (d.spec as { listing?: number }).listing).filter((n) => n !== undefined);
    expect(listings()).toEqual([1, 2]);
    state = state.apply(state.tr.insert(0, code("let c = 3;")));
    expect(listings()).toEqual([1, 2, 3]);
  });
});
