// @vitest-environment jsdom
// ARH-E6: when the student's editor applies the teacher's direct edits by itself, over a real editor and a
// decision that keeps the steps of decideSuggestion (hold, ask, send, apply). Invented texts only.
import { Editor } from "@tiptap/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTextAnchor } from "../../../../../editor-core/src/document/collaboration/index.ts";
import { createEditorExtensions } from "../../../../../editor-core/src/editor/index.ts";
import { SUGGESTION_ACCEPT_META, acceptanceTransaction, planAcceptance, type ActionOutcome, type Suggestion, type SuggestionState } from "../../../../../../src/components/editor/suggestions/index.ts";
import { originOfChange } from "../../../../../../src/components/editor/origin/origin-tracker.ts";
import type { DirectEditRead } from "../../shared/direct-edit-setting/model";
import { RETRY_MS, TEACHER_SUGGESTION_AUTO_APPLY, WRITING_PAUSE_MS, autoApply, holdRejected, type AutoApply } from "./auto-apply";

const NODE = "0f8e2a64-1b3c-4d5e-8f60-718293a4b5c6";
const TEXT = "Tema je kućno kompostiranje u gradu i na selu";
const id = (n: number) => `cccccccc-0000-4000-8000-${String(n).padStart(12, "0")}`;
const anchored = (nodeText: string, quote: string, contextLength = 24) => {
  const start = nodeText.indexOf(quote);
  return createTextAnchor({ nodeId: NODE as never, nodeText, start, end: start + quote.length, contextLength });
};
const edit = (n: number, quote: string, replacement: string, over: Partial<Suggestion> = {}): Suggestion => {
  const start = Math.max(0, TEXT.indexOf(quote));
  return { id: id(n), number: n, state: "pending", rowSeq: 1, replacement, isOwn: false, madeAt: "2026-11-20T10:05:00.000Z",
    anchor: createTextAnchor({ nodeId: NODE as never, nodeText: TEXT, start, end: start + quote.length }), ...over };
};
const on: DirectEditRead = { kind: "ready", state: { enabled: true, changedAt: null } };
const off: DirectEditRead = { kind: "ready", state: { enabled: false, changedAt: null } };

it("is turned off in the application: turning it on is a separate decision", () => {
  expect(TEACHER_SUGGESTION_AUTO_APPLY).toBe(false);
});

describe("the teacher's direct edits in the student's editor", () => {
  let editor: Editor;
  let engines: AutoApply[] = [];
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const element = document.createElement("div");
    document.body.append(element);
    editor = new Editor({ element, extensions: createEditorExtensions(), content: { type: "doc", content: [
      { type: "paragraph", attrs: { nodeId: NODE }, content: [{ type: "text", text: TEXT }] },
    ] } });
  });
  afterEach(() => {
    engines.forEach((e) => e.stop());
    engines = [];
    editor.destroy();
    document.body.innerHTML = "";
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /** The server's list and its one decision per suggestion, and the hold of the editor around it. */
  const start = (rows: Suggestion[], over: { mode?: () => DirectEditRead | Promise<DirectEditRead>; answer?: (s: Suggestion) => ActionOutcome | Promise<ActionOutcome>; hold?: (s: Suggestion) => ActionOutcome | null; late?: () => ActionOutcome | null; server?: Suggestion[] } = {}) => {
    const log: string[] = [];
    const server = over.server ?? rows;
    let deciding = false;
    let open = true;
    let lost: readonly Suggestion[] = [];
    const applied: string[] = [];
    const engine: AutoApply = autoApply({
      editor, open: () => open, deciding: () => deciding,
      readMode: async () => { log.push("mode"); return over.mode ? over.mode() : on; },
      accept: async (s, allow, sending) => {
        log.push(`hold ${s.number}`);
        const refused = over.hold?.(s);
        if (refused) return refused;
        editor.setEditable(false, false);
        try {
          if (!(await allow())) return "unavailable";
          const stopped = over.late?.();
          if (stopped) return stopped;
          sending();
          log.push(`accept ${s.number}`);
          const answer = over.answer ? await over.answer(s) : "ok";
          if (answer !== "ok" && answer !== "pending") return answer;
          const at = server.findIndex((row) => row.id === s.id);
          server[at] = { ...server[at]!, state: "accepted" };
          editor.view.dispatch(acceptanceTransaction(editor.state, planAcceptance(editor.state.doc, s)!, s.id));
          return answer;
        } finally { editor.setEditable(true, false); }
      },
      refresh: () => { log.push("list"); lost = engine.listed([...server]); },
      onApplied: (outcome) => { applied.push(outcome); },
    });
    engines.push(engine);
    engine.listed([...rows]);
    return {
      log, applied, server, engine, lost: () => lost,
      sent: () => log.filter((line) => line.startsWith("accept")),
      decide: (value: boolean) => { deciding = value; }, close: () => { open = false; },
      list: () => { lost = engine.listed([...server]); },
    };
  };
  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
  const press = () => editor.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "Shift", bubbles: true }));

  it("applies the waiting edits one at a time, oldest first, reading the setting before each and a new list after it", async () => {
    // The second suggestion records just the ten characters before its quote.
    const anchor = anchored(TEXT, "na selu", 10);
    const run = start([edit(1, "kućno kompostiranje", "kompostiranje u kućanstvu"), edit(2, "na selu", "u selu", { anchor })]);
    await wait(WRITING_PAUSE_MS);
    expect(run.log).toEqual(["mode", "hold 1", "mode", "accept 1", "list"]);
    await wait(WRITING_PAUSE_MS);
    expect(run.log.slice(5)).toEqual(["mode", "hold 2", "mode", "accept 2", "list"]);
    expect(editor.state.doc.textContent).toBe("Tema je kompostiranje u kućanstvu u gradu i u selu");
    expect(run.applied).toEqual(["ok", "ok"]);
    expect(run.lost()).toEqual([]);
  });

  it("keeps the second edit pending if applying the first changed its recorded context", async () => {
    const run = start([edit(1, "kućno kompostiranje", "kompostiranje u kućanstvu"), edit(2, "na selu", "u selu")]);
    await wait(WRITING_PAUSE_MS * 5);
    expect(run.sent()).toEqual(["accept 1"]);
    expect(run.server.map(s => s.state)).toEqual(["accepted", "pending"]);
    expect(editor.state.doc.textContent).toBe("Tema je kompostiranje u kućanstvu u gradu i na selu");
  });

  it("enters the text as the teacher's suggestion, never as typing", async () => {
    const changes: { meta: unknown; kind: unknown }[] = [];
    editor.on("transaction", ({ transaction }) => {
      if (transaction.docChanged) changes.push({ meta: transaction.getMeta(SUGGESTION_ACCEPT_META), kind: originOfChange([transaction], "unattributed") });
    });
    start([edit(1, "u gradu", "u velikom gradu")]);
    await wait(WRITING_PAUSE_MS);
    expect(changes).toEqual([{ meta: { suggestionId: id(1), source: "teacher-suggestion" }, kind: null }]);
  });

  it.each<[string, DirectEditRead]>([
    ["not allowed", off], ["unreadable", { kind: "unavailable" }], ["read after the sign-in was lost", { kind: "signedOut" }],
  ])("leaves the cards alone while the setting is %s", async (_name, mode) => {
    const run = start([edit(1, "u gradu", "u velikom gradu")], { mode: () => mode });
    await wait(WRITING_PAUSE_MS * 5);
    expect(run.log).toEqual(["mode"]);
    expect(editor.state.doc.textContent).toBe(TEXT);
  });

  it("leaves the cards alone when the reading of the setting fails", async () => {
    const run = start([edit(1, "u gradu", "u velikom gradu")], { mode: () => Promise.reject(new Error("network")) });
    await wait(WRITING_PAUSE_MS * 5);
    expect(run.log).toEqual(["mode"]);
  });

  it("sends nothing when the student withdraws the permission between the reading and the acceptance", async () => {
    let reads = 0;
    const run = start([edit(1, "u gradu", "u velikom gradu")], { mode: () => (++reads === 1 ? on : off) });
    await wait(WRITING_PAUSE_MS * 5);
    expect(run.sent()).toEqual([]);
    expect(editor.state.doc.textContent).toBe(TEXT);
    expect(editor.isEditable).toBe(true);
  });

  it("waits for a pause in writing and for the end of a composition", async () => {
    const run = start([edit(1, "u gradu", "u velikom gradu")]);
    for (let i = 0; i < 5; i += 1) { await wait(WRITING_PAUSE_MS - 100); press(); }
    expect(run.log).toEqual([]);
    const composing = vi.spyOn(editor.view, "composing", "get").mockReturnValue(true);
    await wait(WRITING_PAUSE_MS * 4);
    expect(run.log).toEqual([]);
    composing.mockReturnValue(false);
    await wait(WRITING_PAUSE_MS);
    expect(run.sent()).toEqual(["accept 1"]);
  });

  it("withdraws an acceptance not yet sent when the student presses a key, and applies the edit after the next pause", async () => {
    let reads = 0;
    const run = start([edit(1, "u gradu", "u velikom gradu")], { mode: () => { if (++reads === 2) press(); return on; } });
    await wait(WRITING_PAUSE_MS);
    expect(run.log).toEqual(["mode", "hold 1", "mode", "list"]);
    expect(editor.isEditable).toBe(true);
    await wait(WRITING_PAUSE_MS);
    expect(run.sent()).toEqual(["accept 1"]);
    expect(editor.state.doc.textContent).toContain("u velikom gradu");
  });

  it("keeps an edit whose place is lost as a card and applies the next one", async () => {
    const gone = edit(1, "u gradu", "nešto drugo", { anchor: { ...edit(1, "u gradu", "").anchor, quote: "u šumi" } });
    const run = start([gone, edit(2, "na selu", "u selu")]);
    await wait(WRITING_PAUSE_MS * 5);
    expect(run.sent()).toEqual(["accept 2"]);
    expect(run.server.map((s) => s.state)).toEqual<SuggestionState[]>(["pending", "accepted"]);
  });

  it("never sends a second acceptance after a lost answer, whatever the list says, also from a card opened again", async () => {
    const run = start([edit(1, "u gradu", "u velikom gradu")], { answer: () => "unavailable" });
    await wait(WRITING_PAUSE_MS);
    expect(run.log).toEqual(["mode", "hold 1", "mode", "accept 1", "list"]);
    for (let i = 0; i < 5; i += 1) { run.list(); await wait(RETRY_MS); }
    expect(run.sent()).toEqual(["accept 1"]);
    run.engine.stop();
    const again = start(run.server);
    await wait(RETRY_MS);
    expect(again.log).toEqual([]);
    expect(editor.state.doc.textContent).toBe(TEXT);
  });

  it("names an edit the server holds as accepted that never entered the text", async () => {
    const server = [edit(1, "u gradu", "u velikom gradu")];
    const run = start([...server], { server, answer: (s) => { server[0] = { ...s, state: "accepted" }; return "unavailable"; } });
    await wait(WRITING_PAUSE_MS);
    expect(run.lost().map((s) => s.id)).toEqual([id(1)]);
    expect(run.applied).toEqual([]);
  });

  it("does not name an edit the student then accepted by hand", async () => {
    const run = start([edit(1, "u gradu", "u velikom gradu")], { answer: () => "unavailable" });
    await wait(WRITING_PAUSE_MS);
    run.decide(true);
    run.server[0] = { ...run.server[0]!, state: "accepted" };
    run.list();
    expect(run.lost()).toEqual([]);
    editor.view.dispatch(acceptanceTransaction(editor.state, planAcceptance(editor.state.doc, run.server[0]!)!, id(1)));
    run.decide(false);
    run.list();
    expect(run.lost()).toEqual([]);
    expect(run.sent()).toEqual(["accept 1"]);
    // The same editor remembers it for a card opened again.
    run.engine.stop();
    const again = start(run.server);
    again.list();
    expect(again.lost()).toEqual([]);
  });

  it("still names an edit accepted by hand whose text never entered, until it does", async () => {
    const run = start([edit(1, "u gradu", "u velikom gradu")], { answer: () => "unavailable" });
    await wait(WRITING_PAUSE_MS);
    run.decide(true);
    run.server[0] = { ...run.server[0]!, state: "accepted" };
    run.decide(false);
    run.list();
    expect(run.lost().map((s) => s.id)).toEqual([id(1)]);
    // A card not read since still offers it: once its text enters, the list is read again by itself.
    const before = run.log.length;
    editor.view.dispatch(acceptanceTransaction(editor.state, planAcceptance(editor.state.doc, run.server[0]!)!, id(1)));
    expect(run.log.slice(before)).toEqual(["list"]);
    expect(run.lost()).toEqual([]);
  });

  it("tries again after an attempt stopped between the permission and the sending", async () => {
    let stops = 0;
    const run = start([edit(1, "u gradu", "u velikom gradu")], { late: () => (++stops === 1 ? "conflict" : null) });
    await wait(WRITING_PAUSE_MS);
    expect(run.sent()).toEqual([]);
    await wait(RETRY_MS); run.list(); await wait(WRITING_PAUSE_MS);
    expect(run.sent()).toEqual(["accept 1"]);
    expect(editor.state.doc.textContent).toContain("u velikom gradu");
    expect(run.applied).toEqual(["ok"]);
  });

  it("retries an attempt that ended before anything was sent only after a growing wait", async () => {
    const run = start([edit(1, "u gradu", "u velikom gradu")], { hold: () => "unavailable" });
    await wait(WRITING_PAUSE_MS);
    const holds = () => run.log.filter((line) => line === "hold 1").length;
    expect(holds()).toBe(1);
    run.list(); await wait(RETRY_MS - WRITING_PAUSE_MS - 1);
    expect(holds()).toBe(1);
    await wait(WRITING_PAUSE_MS + 1); run.list(); await wait(WRITING_PAUSE_MS);
    expect(holds()).toBe(2);
    await wait(RETRY_MS); run.list(); await wait(WRITING_PAUSE_MS);
    expect(holds()).toBe(2);
    expect(run.sent()).toEqual([]);
  });

  it("a suggestion that cannot be applied does not hold the newer ones back, and is tried again after its own wait", async () => {
    let failing = true;
    // The later edit is outside the first suggestion's recorded context.
    const anchor = anchored(TEXT, "u gradu", 3);
    const run = start([edit(1, "u gradu", "u velikom gradu", { anchor }), edit(2, "na selu", "u selu")], { hold: (s) => (failing && s.number === 1 ? "unavailable" : null) });
    await wait(WRITING_PAUSE_MS);
    expect(run.log.slice(0, 3)).toEqual(["mode", "hold 1", "list"]);
    expect(run.sent()).toEqual(["accept 2"]);
    failing = false;
    run.list(); await wait(RETRY_MS - 1);
    expect(run.sent()).toEqual(["accept 2"]);
    await wait(1); run.list(); await wait(WRITING_PAUSE_MS);
    expect(run.sent()).toEqual(["accept 2", "accept 1"]);
    expect(editor.state.doc.textContent).toBe("Tema je kućno kompostiranje u velikom gradu i u selu");
  });

  it("never applies by itself what the student rejected, also from a card opened again; the next one goes on", async () => {
    const rows = [edit(1, "u gradu", "u velikom gradu"), edit(2, "na selu", "u selu")];
    holdRejected(editor, id(1));
    const run = start(rows);
    for (let i = 0; i < 4; i += 1) { await wait(RETRY_MS); run.list(); }
    expect(run.sent()).toEqual(["accept 2"]);
    run.engine.stop();
    const again = start([...run.server]);
    await wait(RETRY_MS);
    expect(again.sent()).toEqual([]);
    expect(editor.state.doc.textContent).toBe("Tema je kućno kompostiranje u gradu i u selu");
  });

  it("withdraws an acceptance not yet sent when the student rejects that suggestion", async () => {
    let reads = 0;
    const run = start([edit(1, "u gradu", "u velikom gradu")], { mode: () => { if (++reads === 2) holdRejected(editor, id(1)); return on; } });
    await wait(WRITING_PAUSE_MS * 5);
    expect(run.log).toContain("hold 1");
    expect(run.sent()).toEqual([]);
    expect(editor.state.doc.textContent).toBe(TEXT);
  });

  it("does nothing for an own suggestion, a closed editor, a lost session or while the student decides by hand", async () => {
    const own = start([edit(1, "u gradu", "u velikom gradu", { isOwn: true }), edit(2, "na selu", "u selu", { state: "rejected" })]);
    await wait(WRITING_PAUSE_MS * 2);
    expect(own.log).toEqual([]);
    editor.setEditable(false, false);
    const closed = start([edit(3, "u gradu", "u velikom gradu")]);
    await wait(WRITING_PAUSE_MS * 2);
    expect(closed.log).toEqual([]);
    editor.setEditable(true, false);
    const ended = start([edit(4, "u gradu", "u velikom gradu")]);
    ended.close();
    const busy = start([edit(5, "na selu", "u selu")]);
    busy.decide(true);
    await wait(WRITING_PAUSE_MS * 2);
    expect(ended.log).toEqual([]);
    expect(busy.log).toEqual([]);
    busy.decide(false); busy.list();
    await wait(WRITING_PAUSE_MS);
    expect(busy.sent()).toEqual(["accept 5"]);
  });

  it("keeps the caret, gives the focus back without asking for a scroll, and leaves a focus the student moved", async () => {
    editor.commands.setTextSelection({ from: 3, to: 6 });
    editor.view.focus();
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    start([edit(1, "u gradu", "u velikom gradu")], { answer: () => { editor.view.dom.blur(); return "ok"; } });
    await wait(WRITING_PAUSE_MS);
    expect(document.activeElement).toBe(editor.view.dom);
    expect([editor.state.selection.from, editor.state.selection.to]).toEqual([3, 6]);
    expect(scroll).not.toHaveBeenCalled();

    const field = document.createElement("textarea");
    document.body.append(field);
    const anchor = anchored(editor.state.doc.textContent, "na selu");
    start([edit(2, "na selu", "u selu", { anchor })], { answer: () => { field.focus(); return "ok"; } });
    await wait(WRITING_PAUSE_MS);
    expect(editor.state.doc.textContent).toContain("u selu");
    expect(document.activeElement).toBe(field);
  });
});
