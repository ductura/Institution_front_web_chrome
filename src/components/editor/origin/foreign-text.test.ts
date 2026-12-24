// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { closeHistory, redo, undo, undoDepth } from "@tiptap/pm/history";
import type { Node as PmNode } from "@tiptap/pm/model";
import { type Transaction } from "@tiptap/pm/state";
import { ReplaceStep, type Step } from "@tiptap/pm/transform";
import { afterEach, describe, expect, it } from "vitest";

import { confirmOwnSteps, isForeign, NO_OBSERVATION, receiveForeignSteps, simultaneousPlugins, sourceOfChange } from "@/editor";
import { asMovedText } from "@/editor/moved-text";
import type { SegmentKind } from "@/client/origin-segments";

import { V4_CORE_EXTENSIONS } from "../../../../packages/editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../packages/editor-core/src/editor/schema";
import { originOfChange, OriginTracker } from "./origin-tracker";

/**
 * IP-3: text another writer puts in is never this student's, of no kind, whatever stands around it and whatever is
 * undone; and the student's own text keeps its kinds around it. Invented text and ids only.
 */

const A = "aaaaaaaa-0000-4000-8000-aaaaaaaaaaaa";
const B = "bbbbbbbb-0000-4000-8000-bbbbbbbbbbbb";
const open: Editor[] = [];
afterEach(() => { for (const editor of open.splice(0)) editor.destroy(); });

type Kinds = [string, SegmentKind][];

function sheet(first = "Uvod. ", seed?: { start: number; end: number; kind: SegmentKind }[]) {
  const e = new Editor({
    element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [[A, first], [B, "Kraj."]].map(([nodeId, text]) => ({ type: "paragraph", attrs: { nodeId }, content: [{ type: "text", text }] })) },
  });
  open.push(e);
  e.view.updateState(e.state.reconfigure({ plugins: simultaneousPlugins(e.state.plugins, "ana") }));
  const tracker = new OriginTracker();
  if (seed) tracker.seedWith(new Map([[A, first], [B, "Kraj."]]), seed.map((s) => ({ blockId: A, ...s })));
  let next: SegmentKind | undefined;
  let unsent = 0;
  e.on("transaction", ({ transaction, appendedTransactions }: { transaction: Transaction; appendedTransactions: Transaction[] }) => {
    const all = [transaction, ...appendedTransactions];
    if (!all.some((tr) => tr.docChanged)) return;
    for (const tr of all) if (!isForeign(tr)) unsent += tr.steps.length;
    tracker.apply(all, originOfChange(all, null) ?? next ?? originOfChange(all, sourceOfChange(all, NO_OBSERVATION)), undoDepth(e.state));
    next = undefined;
  });
  const put = (at: number, text: string, kind: SegmentKind) => { next = kind; e.view.dispatch(e.state.tr.insertText(text, at)); };
  const cut = (from: number, to: number) => e.view.dispatch(closeHistory(e.state.tr).delete(from, to));
  /** What the server confirmed so far. */
  let confirmed: PmNode = e.state.doc;
  const others = (build: (tr: Transaction) => Transaction) => {
    const before = e.state.apply(e.state.tr);
    const tr = build(before.reconfigure({ plugins: [] }).tr.replaceWith(0, before.doc.content.size, confirmed.content));
    const steps = tr.steps.slice(1) as Step[];
    expect(receiveForeignSteps(e, steps)).toBe("received");
    confirmed = tr.doc;
  };
  /** The server takes everything this student has written, so the others see it. */
  const save = () => { confirmOwnSteps(e, unsent); unsent = 0; confirmed = e.state.doc; };
  /** The other writer types `text` at `at` of the confirmed document. */
  const theirs = (at: number, text: string) => others((tr) => tr.insertText(text, at));
  const theyCut = (from: number, to: number) => others((tr) => tr.step(new ReplaceStep(from, to, tr.doc.slice(0, 0))));
  const kinds = (): Kinds => {
    const texts = new Map<string, string>();
    e.state.doc.forEach((node) => texts.set(node.attrs.nodeId, node.textContent));
    return tracker.segmentsFor(texts).map((s) => [Array.from(texts.get(s.blockId)!).slice(s.start, s.end).join(""), s.kind]);
  };
  const text = () => e.state.doc.children.map((node) => node.textContent);
  /** Where `part` starts on the sheet. */
  const place = (part: string) => {
    let at = -1;
    e.state.doc.descendants((node, pos) => { const i = node.isText ? node.text!.indexOf(part) : -1; if (at < 0 && i >= 0) at = pos + i; });
    return at;
  };
  return { e, tracker, put, cut, save, theirs, theyCut, kinds, text, place, undo: () => undo(e.state, e.view.dispatch), redo: () => redo(e.state, e.view.dispatch) };
}

describe("another writer's text on this student's sheet", () => {
  it("takes no kind before, inside and after the student's own, and is said to be other text", () => {
    const s = sheet("Uvod. ", [{ start: 0, end: 4, kind: "typed" }]);
    s.put(7, "zalijepljeno", "pasted_unknown");
    s.theirs(3, "TUĐE");
    expect(s.text()[0]).toBe("UvTUĐEod. zalijepljeno");
    expect(s.kinds()).toEqual([["Uv", "typed"], ["od", "typed"], ["zalijepljeno", "pasted_unknown"]]);
    const at = s.place("TUĐE");
    expect(s.tracker.originIn(s.e.state.doc, at, at + 4)).toBe("other");
    expect(s.tracker.originIn(s.e.state.doc, 1, 3)).toBe("typed");
  });

  it("also in what was kept for a revision confirmed later", () => {
    const s = sheet("Uvod. ", [{ start: 0, end: 6, kind: "typed" }]);
    s.theirs(3, "TUĐE");
    const frozen = s.tracker.freeze();
    s.put(1, "X", "typed");
    expect(s.tracker.segmentsFrom(frozen, new Map([[A, "UvTUĐEod. "], [B, "Kraj."]])).map(({ start, end, kind }) => [start, end, kind]))
      .toEqual([[0, 2, "typed"], [6, 10, "typed"]]);
  });

  it("the student's own letters in the middle of it are the student's", () => {
    const s = sheet();
    s.theirs(1, "TUĐE");
    s.put(3, "moje", "typed");
    expect(s.text()[0]).toBe("TUmojeĐEUvod. ");
    expect(s.kinds()).toEqual([["moje", "typed"]]);
  });
});

describe("undo beside another writer", () => {
  it("of the student's insertion leaves the other's text in it, still of no kind", () => {
    const s = sheet();
    s.put(7, "lijepim", "pasted_unknown");
    // The other writer sees the paste once it is saved; here their text lands beside it, on both sides.
    s.theirs(7, "TUĐE");
    s.undo();
    expect(s.text()[0]).toBe("Uvod. TUĐE");
    expect(s.kinds()).toEqual([]);
    s.redo();
    expect(s.text()[0]).toContain("lijepim");
    expect(s.kinds()).toEqual([["lijepim", "pasted_unknown"]]);
  });

  // The history takes back whole ranges: what another writer put between the student's own letters goes with them. The
  // scope of undo is IP-12; until then this pins what happens and that the text returns as the other's, not the student's.
  it("known limit, IP-12: another's text in the middle of the student's insertion goes with it, and returns as the other's", () => {
    const s = sheet();
    s.put(7, "lijepim", "pasted_unknown");
    s.save();
    s.theirs(10, "TUĐE");
    expect(s.text()[0]).toBe("Uvod. lijTUĐEepim");
    expect(s.kinds()).toEqual([["lij", "pasted_unknown"], ["epim", "pasted_unknown"]]);
    s.undo();
    expect(s.text()[0]).toBe("Uvod. ");
    s.redo();
    expect(s.text()[0]).toBe("Uvod. lijTUĐEepim");
    expect(s.kinds()).toEqual([["lij", "pasted_unknown"], ["epim", "pasted_unknown"]]);
    const at = s.place("TUĐE");
    expect(s.tracker.originIn(s.e.state.doc, at, at + 4)).toBe("other");
  });

  it("brings a removed paste back with its kind, though others wrote on both sides meanwhile", () => {
    const s = sheet();
    s.put(7, "lijepim", "pasted_unknown");
    s.cut(s.place("lijepim"), s.place("lijepim") + 7);
    s.theirs(1, "PRIJE ");
    s.theirs(s.place("Kraj") + 5, " POSLIJE");
    expect(s.kinds()).toEqual([]);
    s.undo();
    expect(s.text()).toEqual(["PRIJE Uvod. lijepim", "Kraj. POSLIJE"]);
    expect(s.kinds()).toEqual([["lijepim", "pasted_unknown"]]);
  });

  it("brings back text that stands twice with a kind that is not known, never a guessed one", () => {
    const s = sheet();
    s.put(7, "isto", "pasted_unknown");
    s.put(s.place("Kraj"), "isto", "typed");
    s.cut(s.place("isto"), s.place("isto") + 4);
    s.theirs(1, "PRIJE ");
    s.undo();
    expect(s.text()).toEqual(["PRIJE Uvod. isto", "istoKraj."]);
    expect(s.kinds().filter(([, kind]) => kind !== "typed")).toEqual([["isto", "unknown_input"]]);
  });

  it("of another's text the student removed gives it back as the other's", () => {
    const s = sheet();
    s.theirs(1, "TUĐE");
    s.cut(1, 5);
    expect(s.text()[0]).toBe("Uvod. ");
    s.undo();
    expect(s.text()[0]).toBe("TUĐEUvod. ");
    expect(s.kinds()).toEqual([]);
    expect(s.tracker.originIn(s.e.state.doc, 1, 5)).toBe("other");
  });
});

it("a move the editor makes in two changes keeps its kinds, or none is guessed, when another's change comes between", () => {
  for (const between of [false, true]) {
    const s = sheet();
    s.put(7, "lijepim", "pasted_unknown");
    const from = s.place("lijepim");
    const cut = s.e.state.tr.delete(from, from + 7);
    s.e.view.dispatch(cut);
    if (between) s.theirs(1, "PRIJE ");
    const at = s.place("Kraj");
    const put = s.e.state.tr.insertText("lijepim", at);
    asMovedText(put, [{ from, to: from + 7, at }], cut);
    s.e.view.dispatch(put);
    expect(s.text()[1]).toBe("lijepimKraj.");
    const kinds = s.kinds();
    expect(kinds).toHaveLength(1);
    expect(kinds[0]![0]).toBe("lijepim");
    expect(between ? ["pasted_unknown", "unknown_input"] : ["pasted_unknown"]).toContain(kinds[0]![1]);
  }
});

it("the student's kinds stay when others remove text beside them", () => {
  const s = sheet();
  s.put(7, "lijepim", "pasted_unknown");
  s.theyCut(1, 4);
  expect(s.text()[0]).toBe("d. lijepim");
  expect(s.kinds()).toEqual([["lijepim", "pasted_unknown"]]);
});
