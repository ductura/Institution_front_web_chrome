// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { closeHistory, redo, undo, undoDepth } from "@tiptap/pm/history";
import type { Node as PmNode } from "@tiptap/pm/model";
import { type Transaction } from "@tiptap/pm/state";
import { ReplaceStep, type Step } from "@tiptap/pm/transform";
import { afterEach, describe, expect, it } from "vitest";

import { confirmOwnSteps, NO_OBSERVATION, receiveForeignSteps, simultaneousPlugins, sourceOfChange } from "@/editor";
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
  e.on("transaction", ({ transaction, appendedTransactions }: { transaction: Transaction; appendedTransactions: Transaction[] }) => {
    const all = [transaction, ...appendedTransactions];
    if (!all.some((tr) => tr.docChanged)) return;
    tracker.apply(all, originOfChange(all, null) ?? next ?? originOfChange(all, sourceOfChange(all, NO_OBSERVATION)), undoDepth(e.state));
    next = undefined;
  });
  const put = (at: number, text: string, kind: SegmentKind) => { next = kind; e.view.dispatch(e.state.tr.insertText(text, at)); };
  const cut = (from: number, to: number) => e.view.dispatch(closeHistory(e.state.tr).delete(from, to));
  /** This student's steps the server has not confirmed. */
  const waiting = (): Step[] => {
    const collab = e.state.plugins.find((plugin) => (plugin as unknown as { key: string }).key.startsWith("collab"))!;
    return (collab.getState(e.state) as { unconfirmed: { step: Step }[] }).unconfirmed.map(({ step }) => step);
  };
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
  const save = () => { confirmOwnSteps(e, waiting().length); confirmed = e.state.doc; };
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
  /** The student moves `[from, to)` to `to2` of the sheet without it, as the editor does. */
  const move = (from: number, to: number, to2: number) => {
    const slice = e.state.doc.slice(from, to);
    const tr = closeHistory(e.state.tr).delete(from, to).insert(to2, slice.content);
    e.view.dispatch(asMovedText(tr, [{ from, to, at: to2 }]));
  };
  /** The server takes only the first `count` steps. */
  const saveSome = (count: number) => {
    let doc = confirmed;
    for (const step of waiting().slice(0, count)) doc = step.apply(doc).doc!;
    confirmOwnSteps(e, count); confirmed = doc;
  };
  return { e, tracker, put, cut, move, saveSome, confirmed: () => confirmed, unsent: () => waiting().length, save, theirs, theyCut, kinds, text, place, undo: () => undo(e.state, e.view.dispatch), redo: () => redo(e.state, e.view.dispatch) };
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
  // scope of undo is IP-12a; until then this pins what happens and that the text returns as the other's, not the student's.
  it("known limit, IP-12a: another's text in the middle of the student's insertion goes with it, and returns as the other's", () => {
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

  it.each([
    ["the exact kind while the removal is not confirmed", false, "pasted_unknown"],
    ["a kind that is not known once it is, never a guessed one", true, "unknown_input"],
  ] as const)("brings back text that stands twice with %s", (_, saved, kind) => {
    const s = sheet();
    s.put(7, "isto", "pasted_unknown");
    s.put(s.place("Kraj"), "isto", "typed");
    s.cut(s.place("isto"), s.place("isto") + 4);
    if (saved) s.save();
    s.theirs(1, "PRIJE ");
    s.undo();
    expect(s.text()).toEqual(["PRIJE Uvod. isto", "istoKraj."]);
    expect(s.kinds().filter(([, k]) => k !== "typed")).toEqual([["isto", kind]]);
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

describe("this student's unconfirmed changes put on again over another's", () => {
  const typed = [{ start: 0, end: 10, kind: "typed" as const }];

  it("a removal of another's text and its undo leave it the other's, whatever comes next", () => {
    const s = sheet("Uvod. ", [{ start: 0, end: 6, kind: "typed" }]);
    s.theirs(3, "TUĐE");
    s.cut(3, 7);
    s.undo();
    s.theirs(s.e.state.doc.content.size - 1, "DRUGO");
    expect(s.text()[0]).toBe("UvTUĐEod. ");
    expect(s.kinds()).toEqual([["Uv", "typed"], ["od. ", "typed"]]);
    expect(s.tracker.originIn(s.e.state.doc, 3, 7)).toBe("other");
  });

  it("a move of another's text leaves it the other's", () => {
    const s = sheet("0123456789", typed);
    s.theirs(8, "B");
    s.move(8, 11, 1);
    s.theyCut(9, 11);
    expect(s.text()[0]).toContain("B");
    const at = s.place("B");
    expect(s.tracker.originIn(s.e.state.doc, at, at + 1)).toBe("other");
    expect(s.kinds().some(([part]) => part.includes("B"))).toBe(false);
    expect(s.kinds().every(([, kind]) => kind === "typed")).toBe(true);
  });

  // The student's cut "4w" goes away with the "4" the other removed, as in prosemirror-collab: "w" is back on the sheet.
  it("a paste beside loaded typed text stays a paste when the student's cut of it is lost (known limit of the cut)", () => {
    const s = sheet("0123456789", typed);
    s.put(6, "wv", "pasted_unknown");
    s.cut(5, 7);
    s.theyCut(5, 6);
    expect(s.text()[0]).toBe("0123wv56789");
    expect(s.kinds()).toEqual([["0123", "typed"], ["wv", "pasted_unknown"], ["56789", "typed"]]);
  });

  it("another's text put into what the student has just cut comes back as the other's, by undo, redo and undo", () => {
    const s = sheet("0123456789", typed);
    s.cut(7, 11);
    s.theirs(9, "FDB");
    s.undo();
    const check = () => {
      expect(s.text()[0]).toBe("01234567FDB89");
      expect(s.kinds()).toEqual([["01234567", "typed"], ["89", "typed"]]);
      const at = s.place("FDB");
      expect(s.tracker.originIn(s.e.state.doc, at, at + 3)).toBe("other");
    };
    check();
    s.redo();
    s.undo();
    check();
  });

  it("text put into a change the server has half confirmed is not claimed when that change comes back", () => {
    const s = sheet("0123456789", typed);
    s.put(2, "nop", "pasted_unknown");
    s.e.view.dispatch(s.e.state.tr.insertText("b", 4));
    s.undo();
    s.saveSome(3);
    s.theirs(s.confirmed().textBetween(1, s.confirmed().child(0).content.size + 1).indexOf("p") + 1, "DRUGO");
    s.redo();
    expect(s.text()[0]).toMatch(/DRUGO/);
    expect(s.kinds().filter(([part]) => /[A-Z]/.test(part))).toEqual([]);
  });

  it("the ranges of a revision read late still find their text after moves and others' changes", () => {
    const s = sheet("0123456789");
    s.move(8, 11, 1);
    s.theirs(1, "PRVO");
    s.cut(1, 3);
    s.theirs(1, "DRUGO");
    s.tracker.seedWith(new Map([[A, "0123456789"], [B, "Kraj."]]), [{ blockId: A, start: 0, end: 5, kind: "typed" }, { blockId: A, start: 5, end: 10, kind: "pasted_unknown" }]);
    const kinds = new Map(s.kinds().flatMap(([part, kind]) => Array.from(part).map((c) => [c, kind] as const)));
    for (const c of s.text()[0]!) expect(kinds.get(c), c).toBe(/[A-Z]/.test(c) ? undefined : c < "5" ? "typed" : "pasted_unknown");
  });

  it("a sheet whose earlier changes were not seen claims nothing as typed", () => {
    const s = sheet("0123456789", typed);
    s.put(1, "a", "typed");
    const late = new OriginTracker();
    late.seedWith(new Map([[A, "a0123456789"], [B, "Kraj."]]), [{ blockId: A, start: 0, end: 11, kind: "typed" }]);
    const see = ({ transaction }: { transaction: Transaction }) => late.apply([transaction], null, 0);
    s.e.on("transaction", see);
    s.theirs(1, "TUĐE");
    expect(late.originIn(s.e.state.doc, 1, 5)).not.toBe("typed");
    expect(late.segmentsFor(new Map([[A, s.text()[0]!]]))).toEqual([]);
  });
});

/**
 * Each character says who wrote it: digits were loaded as typed, "a" to "m" the student typed, "n" to "z" the student
 * pasted, capitals are another's. `ORIGIN_RUNS` makes more rounds.
 */
describe("random changes of two writers", () => {
  const RUNS = Number(process.env.ORIGIN_RUNS ?? 150);
  const SEED = Number(process.env.ORIGIN_SEED ?? 1);

  it("never give another's character a kind, nor call a paste typed", () => {
    let unknown = 0;
    let known = 0;
    for (let run = 0; run < RUNS; run += 1) {
      let state = (SEED * 1_000_003 + run * 7919) >>> 0;
      const random = (below: number) => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return Math.floor((state / 2 ** 32) * below); };
      const letters = (from: string) => Array.from({ length: 1 + random(3) }, () => String.fromCharCode(from.charCodeAt(0) + random(13))).join("");
      const s = sheet("0123456789", [{ start: 0, end: 10, kind: "typed" }]);
      const log: string[] = [];
      const size = (doc: PmNode) => doc.child(0).content.size;
      for (let turn = 0; turn < 22; turn += 1) {
        const here = size(s.e.state.doc);
        const from = 1 + random(here + 1);
        const to = Math.min(here + 1, from + 1 + random(4));
        const what = random(9);
        const there = size(s.confirmed());
        const at = 1 + random(there + 1);
        const end = Math.min(there + 1, at + 1 + random(3));
        log.push(`${what}:${from}-${to}/${at}-${end}`);
        if (what === 0) s.put(from, letters("a"), "typed");
        else if (what === 1) s.put(from, letters("n"), "pasted_unknown");
        else if (what === 2 && to > from) s.cut(from, to);
        else if (what === 3 && to > from) s.move(from, to, 1 + random(here - (to - from) + 1));
        else if (what === 4) s.undo();
        else if (what === 5) s.redo();
        else if (what === 6) { if (s.unsent() > 1 && random(2)) s.saveSome(1 + random(s.unsent() - 1)); else if (s.unsent() > 0) s.save(); }
        else if (what === 7) s.theirs(at, letters("A"));
        else if (what === 8 && end > at) s.theyCut(at, end);
        const said = `${run} ${s.text()[0]} ${log.join(" ")}`;
        for (const [part, kind] of s.kinds()) {
          for (const c of part) {
            if (kind === "unknown_input") unknown += 1; else known += 1;
            if (/[A-Z]/.test(c) && part !== "Kraj.") expect.fail(`another's ${c} is ${kind}: ${said}`);
            if (/[n-z]/.test(c) && kind !== "pasted_unknown" && kind !== "unknown_input") expect.fail(`pasted ${c} is ${kind}: ${said}`);
            if (/[0-9a-m]/.test(c) && kind !== "typed" && kind !== "unknown_input") expect.fail(`typed ${c} is ${kind}: ${said}`);
          }
        }
        // Text with no kind at all is as unknown as text said to be.
        const claimed = s.kinds().reduce((sum, [part]) => sum + (part === "Kraj." ? 0 : part.length), 0);
        unknown += s.text()[0]!.replace(/[A-Z]/g, "").length - claimed;
        s.e.state.doc.child(0).forEach((node, offset) => Array.from(node.text ?? "").forEach((c, i) => {
          if (/[A-Z]/.test(c) && s.tracker.originIn(s.e.state.doc, 1 + offset + i, 2 + offset + i) === "typed") expect.fail(`${c} said typed: ${said}`);
        }));
      }
      s.e.destroy();
      open.length = 0;
    }
    // Text of a known kind must not hide behind "unknown".
    expect(unknown / (unknown + known), "part of unknown").toBeLessThan(0.05);
  }, 600_000);
});
