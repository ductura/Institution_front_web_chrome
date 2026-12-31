import { getSchema } from "@tiptap/core";
import { history, undo } from "@tiptap/pm/history";
import { EditorState } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { createTextAnchor } from "../document/collaboration";
import type { NodeId } from "../document/document";

import { anchorRange, commentHighlightKey, commentHighlightPlugin, createAnchorPlacer } from "./comment-anchor";
import { createEditorExtensions, NODE_ID_ATTRIBUTE } from "./schema";

const schema = getSchema(createEditorExtensions());
const A = "0f8e2a64-1b3c-4d5e-8f60-718293a4b5c6" as NodeId;
const B = "1f8e2a64-1b3c-4d5e-8f60-718293a4b5c6" as NodeId;

const para = (id: string, ...parts: (string | [string, "bold"])[]) => schema.node(
  "paragraph",
  { [NODE_ID_ATTRIBUTE]: id },
  parts.map((p) => (typeof p === "string" ? schema.text(p) : schema.text(p[0], [schema.marks.bold!.create()]))),
);
const docOf = (...blocks: ReturnType<typeof para>[]) => schema.node("doc", null, blocks);
const anchorIn = (nodeId: NodeId, nodeText: string, quote: string) =>
  createTextAnchor({ nodeId, nodeText, start: nodeText.indexOf(quote), end: nodeText.indexOf(quote) + quote.length });

const textAt = (doc: ReturnType<typeof docOf>, r: { from: number; to: number } | null) =>
  r ? doc.textBetween(r.from, r.to) : null;

describe("anchorRange", () => {
  it("places the quote in its own paragraph, across marks", () => {
    const text = "Gradske knjižnice su mjesto susreta.";
    const doc = docOf(para(B, "Drugi odlomak."), para(A, "Gradske ", ["knjižnice", "bold"], " su mjesto susreta."));
    expect(textAt(doc, anchorRange(doc, anchorIn(A, text, "knjižnice su")))).toBe("knjižnice su");
  });

  it("follows the quote when the student added text before it (moved)", () => {
    const anchor = anchorIn(A, "Uvod u temu.", "temu");
    const doc = docOf(para(A, "Kratki uvod u temu."));
    expect(textAt(doc, anchorRange(doc, anchor))).toBe("temu");
  });

  it("keeps the second occurrence across an insertion, then loses it when only the first remains", () => {
    const text = "Prvi vrt. Drugi vrt.";
    const start = text.lastIndexOf("vrt");
    const anchor = createTextAnchor({ nodeId: A, nodeText: text, start, end: start + 3 });
    const moved = "Novi uvod. " + text;
    const from = 1 + moved.lastIndexOf("vrt");
    expect(anchorRange(docOf(para(A, moved)), anchor)).toEqual({ from, to: from + 3 });
    expect(anchorRange(docOf(para(A, "Prvi vrt. Drugi park.")), anchor)).toBeNull();
    expect(anchorRange(docOf(para(A, "Prvi vrt.")), anchor)).toBeNull();
    expect(anchorRange(docOf(para(A, text)), anchor)).toEqual({ from: start + 1, to: start + 4 });
  });

  it("does not jump to a later copy after the first occurrence is deleted", () => {
    const anchor = anchorIn(A, "Prvi vrt. Drugi vrt.", "vrt");
    expect(anchorRange(docOf(para(A, "Drugi vrt.")), anchor)).toBeNull();
  });

  it("waits for block identity to be unique after copying a paragraph", () => {
    const anchor = anchorIn(A, "Zeleni vrt.", "vrt");
    expect(anchorRange(docOf(para(A, "Zeleni vrt."), para(A, "Zeleni vrt.")), anchor)).toBeNull();
    expect(anchorRange(docOf(para(A, "Zeleni vrt."), para(B, "Zeleni vrt.")), anchor)).toEqual({ from: 8, to: 11 });
  });

  it("gives no place when the paragraph is gone, the quote is gone or it is ambiguous", () => {
    const anchor = anchorIn(A, "Jedna rečenica.", "rečenica");
    expect(anchorRange(docOf(para(B, "Jedna rečenica.")), anchor)).toBeNull();
    expect(anchorRange(docOf(para(A, "Sasvim drukčije.")), anchor)).toBeNull();
    const twice = { ...anchor, prefix: "", suffix: "", startHint: 40, endHint: 48 };
    expect(anchorRange(docOf(para(A, "rečenica i rečenica")), twice)).toBeNull();
  });
});

describe("createAnchorPlacer", () => {
  it("resolves again only when the document or the list changed (F-093)", () => {
    const anchor = anchorIn(A, "Uvod u temu.", "temu");
    let resolved = 0;
    const place = createAnchorPlacer((item: { anchor: typeof anchor | null }) => {
      resolved += 1;
      return item.anchor;
    });
    const items = [{ anchor }, { anchor: null }];
    const doc = docOf(para(A, "Kratki uvod u temu."));
    const first = place(doc, items);
    expect(first.map((r) => textAt(doc, r))).toEqual(["temu", null]);
    // A cursor move keeps the document object: nothing is resolved again.
    expect(place(doc, items)).toBe(first);
    expect(resolved).toBe(2);
    const edited = docOf(para(A, "Novi uvod u temu."));
    expect(place(edited, items).map((r) => textAt(edited, r))).toEqual(["temu", null]);
    expect(place(edited, [...items])).not.toBe(first);
    expect(resolved).toBe(6);
  });
});

describe("commentHighlightPlugin", () => {
  it("decorates the given ranges and leaves the document unchanged", () => {
    const doc = docOf(para(A, "Gradske knjižnice."));
    const state = EditorState.create({ doc, plugins: [commentHighlightPlugin()] });
    const next = state.apply(state.tr.setMeta(commentHighlightKey, [{ from: 9, to: 18 }]));
    expect(next.doc.eq(doc)).toBe(true);
    const found = commentHighlightKey.getState(next)!.find();
    expect(found.map((d) => [d.from, d.to])).toEqual([[9, 18]]);
  });
});

it.each(["Veliki", "Mali"])("does not move a deleted comment onto the later %s vrt sentence", (opening) => {
  const first = "Mali vrt bio je jedina zelena površina u susjedstvu. ";
  const next = `${opening} vrt ima staklenik.`;
  const anchor = anchorIn(A, first + next, "vrt");
  const tr = EditorState.create({ doc: docOf(para(A, first + next)) }).tr.delete(1, first.length + 1);
  expect(tr.mapping.mapResult(1 + anchor.startHint, 1).deleted).toBe(true);
  expect(anchorRange(tr.doc, anchor)).toBeNull();
});

it("does not jump over a missing quote even when the neighbour was outside the saved context", () => {
  for (let gap = 0; gap <= 96; gap++) {
    const text = "Mali vrt." + " ".repeat(gap) + "Veliki vrt.";
    const anchor = anchorIn(A, text, "vrt");
    const tr = EditorState.create({ doc: docOf(para(A, text)) }).tr.delete(6, 9);
    expect(tr.mapping.mapResult(6, 1).deleted).toBe(true);
    expect(anchorRange(tr.doc, anchor)).toBeNull();
  }
});

it("does not mistake the surviving full stop for the context of the second quote", () => {
  for (let gap = 0; gap <= 96; gap++) {
    const text = "Mali vrt." + " ".repeat(gap) + "Veliki vrt.";
    const start = text.lastIndexOf("vrt");
    const anchor = createTextAnchor({ nodeId: A, nodeText: text, start, end: start + 3 });
    const state = EditorState.create({ doc: docOf(para(A, text)) });
    for (const tr of [state.tr.delete(start + 1, start + 4), state.tr.delete(10, text.length + 1)]) {
      expect(tr.mapping.mapResult(start + 1, 1).deleted).toBe(true);
      expect(anchorRange(tr.doc, anchor)).toBeNull();
    }
  }
});

it("distinguishes deletion from rewriting the ending even when the resulting texts are identical", () => {
  const first = "Mali vrt bio je jedina zelena površina u susjedstvu. ";
  const next = "Mali vrt bio je pun cvijeća.";
  const anchor = anchorIn(A, first + next, "vrt");
  const state = EditorState.create({ doc: docOf(para(A, first + next)), plugins: [history(), commentHighlightPlugin()] });
  expect(anchorRange(state.doc, anchor)).toEqual({ from: 6, to: 9 });
  const deleted = state.apply(state.tr.delete(1, first.length + 1));
  const kept = state.apply(state.tr.delete(9, first.length + 9));
  expect(kept.doc.eq(deleted.doc)).toBe(true);
  expect(anchorRange(deleted.doc, anchor)).toBeNull();
  expect(anchorRange(kept.doc, anchor)).toEqual({ from: 6, to: 9 });
  const edited = deleted.apply(deleted.tr.insertText("Uvod. ", 1));
  expect(anchorRange(edited.doc, { ...anchor })).toBeNull();
  const unrelated = deleted.apply(deleted.tr.insertText("Mali vrt raste. ", 1));
  expect(anchorRange(unrelated.doc, anchor)).toBeNull();
  const restored = deleted.apply(deleted.tr.insertText(first, 1));
  expect(anchorRange(restored.doc, anchor)).toEqual({ from: 6, to: 9 });
  expect(undo(deleted, (tr) => {
    expect(anchorRange(deleted.apply(tr).doc, anchor)).toEqual({ from: 6, to: 9 });
  })).toBe(true);
});

it("does not jump to the next sentence when typing over the first, and restores on undo", () => {
  const first = "Mali vrt bio je jedina zelena površina u susjedstvu. ";
  const text = first + "Mali vrt bio je pun cvijeća.";
  const anchor = anchorIn(A, text, "vrt");
  const state = EditorState.create({ doc: docOf(para(A, text)), plugins: [history(), commentHighlightPlugin()] });
  const original = anchorRange(state.doc, anchor);
  expect(original).toEqual({ from: 6, to: 9 });
  const replace = (value: string) => state.apply(state.tr.insertText(value, 1, first.length + 1));
  expect(anchorRange(replace(first).doc, anchor)).toEqual(original);
  const changed = replace("Uvod. ");
  expect(anchorRange(changed.doc, anchor)).toBeNull();
  expect(undo(changed, (tr) => {
    expect(anchorRange(changed.apply(tr).doc, anchor)).toEqual(original);
  })).toBe(true);
});

describe("a commented sentence that moves or is rewritten (#3937 review)", () => {
  const before = "Park je dugo bio zapušten. ";
  const sentence = "Grad je postavio nove klupe uz jezero i uredio staze za šetnju.";
  const after = " Posjetitelji ih rado koriste.";
  const text = before + sentence + after;
  const start = () => EditorState.create({ doc: docOf(para(A, text)), plugins: [history(), commentHighlightPlugin()] });
  const anchor = () => anchorIn(A, text, "nove klupe");
  const from = 1 + before.length;
  const to = from + sentence.length;

  const cases: [string, (state: EditorState) => EditorState][] = [
    ["cut and pasted at the end", (state) => {
      const cut = state.apply(state.tr.delete(from, to));
      expect(anchorRange(cut.doc, anchor())).toBeNull();
      return cut.apply(cut.tr.insertText(" " + sentence, cut.doc.content.size - 1));
    }],
    ["cut and pasted at the start", (state) => {
      const cut = state.apply(state.tr.delete(from, to));
      expect(anchorRange(cut.doc, anchor())).toBeNull();
      return cut.apply(cut.tr.insertText(sentence + " ", 1));
    }],
    ["dragged to the start", (state) => state.apply(state.tr.delete(from, to).insertText(sentence + " ", 1))],
    ["rewritten before the quote", (state) => state.apply(state.tr.insertText(sentence.replace("Grad je postavio", "Uprava je dodala"), from, to))],
    ["rewritten after the quote", (state) => state.apply(state.tr.insertText(sentence.replace("uz jezero", "kraj vode"), from, to))],
  ];

  it.each(cases)("keeps the comment on a sentence %s", (_name, act) => {
    const state = start();
    expect(textAt(state.doc, anchorRange(state.doc, anchor()))).toBe("nove klupe");
    const next = act(state);
    expect(textAt(next.doc, anchorRange(next.doc, anchor()))).toBe("nove klupe");
  });

  it.each(cases.slice(1, 3))("finds it after reopening when %s", (_name, act) => {
    const moved = act(start()).doc;
    expect(textAt(docOf(para(A, moved.textContent)), anchorRange(docOf(para(A, moved.textContent)), anchor()))).toBe("nove klupe");
  });
});
