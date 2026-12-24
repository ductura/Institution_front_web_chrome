// @vitest-environment jsdom
/**
 * ED-POB-99: before lines become a table, whose cells keep no ranges of origin, the sheet's own record is asked where
 * the text came from. Real pastes and real changes of the editor; invented text and ids only.
 */
import { Editor } from "@tiptap/core";
import { undo, undoDepth } from "@tiptap/pm/history";
import type { Transaction } from "@tiptap/pm/state";
import { afterEach, describe, expect, it } from "vitest";

import { NO_OBSERVATION, sourceOfChange } from "@/editor";
import type { OriginSegmentsPort, OriginStoredAnswer } from "@/client/origin-segments";

import { planConversion } from "../../../../packages/editor-core/src/editor/convert-block";
import { V4_CORE_EXTENSIONS } from "../../../../packages/editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../packages/editor-core/src/editor/schema";
import { originOfText, provideOrigins } from "./origin-query";
import { OriginReporter } from "./origin-reporter";

const A = "aaaaaaaa-0000-4000-8000-aaaaaaaaaaaa";
const LINE = "Grad | Broj";
const NONE: OriginStoredAnswer = { kind: "ready", revision: null, segments: [] };

let editor: Editor | null = null;
afterEach(() => { editor?.destroy(); editor = null; });

/** A sheet loaded at revision 3 with `text`; `stored`: what the server answers about its origin. */
function sheet(text = "", stored: OriginStoredAnswer | Promise<OriginStoredAnswer> = NONE) {
  editor = new Editor({
    element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [{ type: "paragraph", attrs: { nodeId: A }, content: text ? [{ type: "text", text }] : [] }] },
  });
  const e = editor;
  const port: OriginSegmentsPort = { record: () => Promise.resolve({ kind: "empty" }), stored: () => Promise.resolve(stored) };
  const reporter = new OriginReporter(port, "ogledni-rad");
  e.on("transaction", ({ transaction, appendedTransactions }: { transaction: Transaction; appendedTransactions: Transaction[] }) => {
    const all = [transaction, ...appendedTransactions];
    if (all.some((tr) => tr.docChanged)) reporter.note(all, typed ? "editor" : sourceOfChange(all, NO_OBSERVATION), undoDepth(e.state));
  });
  let typed = false;
  const type = (value: string) => { typed = true; e.view.dispatch(e.state.tr.insertText(value)); typed = false; };
  provideOrigins(e, reporter);
  return {
    e, reporter, type,
    seed: (revision: number | null = 3) => reporter.seed(revision, { nodes: [{ id: A, children: [{ type: "text", text }] }] }),
    table: () => {
      const plan = planConversion(e.state, "table", (from, to) => originOfText(e, from, to));
      return plan.blocked ?? plan.losses;
    },
  };
}

describe("lines to a table ask the record of origin", () => {
  it("typed lines may go in, with the loss shown first", async () => {
    const s = sheet();
    await s.seed();
    s.type(LINE);
    expect(s.table()).toEqual(["cellOrigin"]);
  });

  it("a real paste is refused, alone, among typed text and after it changed its kind of block", async () => {
    const s = sheet();
    await s.seed();
    s.e.view.pasteText(LINE, new Event("paste") as ClipboardEvent);
    expect(s.e.state.doc.textContent).toBe(LINE);
    expect(s.table()).toBe("origin");
    s.type(" | Moj stupac");
    expect(s.table()).toBe("origin");
    const quote = planConversion(s.e.state, "quote", () => "unknown");
    if (quote.blocked === null) s.e.view.dispatch(quote.tr);
    expect(s.table()).toBe("origin");
    undo(s.e.state, s.e.view.dispatch);
    expect(s.table()).toBe("origin");
  });

  it("text read out of a table has no confirmed origin, so it does not go back in", async () => {
    const s = sheet();
    await s.seed();
    s.type(LINE);
    const table = planConversion(s.e.state, "table", () => "typed");
    if (table.blocked === null) s.e.view.dispatch(table.tr);
    s.e.commands.setNodeSelection(0);
    const text = planConversion(s.e.state, "paragraph", () => "typed");
    if (text.blocked === null) s.e.view.dispatch(text.tr);
    expect(s.e.state.doc.textContent).toBe(LINE);
    expect(s.table()).toBe("origin");
  });

  it("the ranges of an earlier session count, before and after the first change", async () => {
    const s = sheet(LINE, { kind: "ready", revision: 3, segments: [{ blockId: A, start: 0, end: 4, kind: "pasted_unknown" }] });
    await s.seed();
    expect(s.table()).toBe("origin");
    s.e.commands.setTextSelection(1 + LINE.length);
    s.type("evi");
    expect(s.table()).toBe("origin");
    const own = sheet(LINE, { kind: "ready", revision: 3, segments: [{ blockId: A, start: 0, end: LINE.length, kind: "typed" }] });
    await own.seed();
    expect(own.table()).toEqual(["cellOrigin"]);
  });

  it("while the record of the loaded text is not known, only text typed since then may go in", async () => {
    let answer: (stored: OriginStoredAnswer) => void = () => {};
    const s = sheet(LINE, new Promise((resolve) => { answer = resolve; }));
    const seeded = s.seed();
    expect(s.table()).toBe("originUnknown");
    answer(NONE);
    await seeded;
    expect(s.table()).toEqual(["cellOrigin"]);

    for (const stored of [{ kind: "unavailable" }, { kind: "ready", revision: 2, segments: [{ blockId: A, start: 0, end: 4, kind: "typed" }] }] as const) {
      const late = sheet(LINE, stored);
      await late.seed();
      expect(late.table()).toBe("originUnknown");
      late.e.commands.selectAll();
      late.type("Moj | redak");
      expect(late.table()).toEqual(["cellOrigin"]);
    }
    const owed = sheet(LINE);
    await owed.seed(null);
    expect(owed.table()).toBe("originUnknown");
  });

  it("a stored range without a place on the sheet leaves the loaded text unknown, never typed", async () => {
    const elsewhere = "bbbbbbbb-0000-4000-8000-bbbbbbbbbbbb";
    for (const lost of [{ blockId: elsewhere, start: 0, end: 4 }, { blockId: A, start: 0, end: LINE.length + 5 }, { blockId: A, start: 3, end: 3 }]) {
      const s = sheet(LINE, { kind: "ready", revision: 3, segments: [{ ...lost, kind: "pasted_unknown" }] });
      await s.seed();
      expect(s.table()).toBe("originUnknown");
      s.e.commands.setTextSelection(1 + LINE.length);
      s.type("evi");
      expect(s.table()).toBe("originUnknown");
      s.e.commands.selectAll();
      s.type("Moj | redak");
      expect(s.table()).toEqual(["cellOrigin"]);
    }
  });

  it("a sheet nobody named is unknown, and one without a record has nothing to lose", () => {
    const s = sheet(LINE);
    const off = provideOrigins(s.e, null);
    expect(s.table()).toEqual(["cellOrigin"]);
    off();
    expect(s.table()).toBe("originUnknown");
  });
});
