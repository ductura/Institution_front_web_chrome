import { describe, expect, it } from "vitest";
import { Schema } from "@tiptap/pm/model";
import { EditorState, TextSelection } from "@tiptap/pm/state";

import { readAloudEntries } from "./ReadAloudControls";
import { bindReading, createEditorReading, statusText } from "./ReadAloudHost";
import { docRangeOf, readAloudPlugin, READ_ALOUD_KEY, scopeRange, sourceOfScope } from "./highlight";
import type { ReadAloudHost, SpeechUtteranceLike, SpeechVoice } from "./support";

// WEB-V20-NAGLAS-UREDNIK: invented text; fake speechSynthesis; a plain ProseMirror state stands in for the editor.
const schema = new Schema({
  nodes: {
    doc: { content: "paragraph+" },
    paragraph: { content: "text*", group: "block" },
    text: { group: "inline" },
  },
});
const para = (s: string) => schema.node("paragraph", null, s ? [schema.text(s)] : []);
const doc = schema.node("doc", null, [para("Prva rečenica. Druga rečenica."), para("Treći odlomak."), para("")]);

function fakeEditor(selFrom?: number, selTo?: number) {
  let state = EditorState.create({ doc, plugins: [readAloudPlugin()] });
  if (selFrom !== undefined) state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, selFrom, selTo ?? selFrom)));
  const dispatched: { docChanged: boolean }[] = [];
  const editor = {
    isDestroyed: false,
    get state() { return state; },
    view: { dispatch(tr: never) { dispatched.push({ docChanged: (tr as { docChanged: boolean }).docChanged }); state = state.apply(tr); } },
  };
  return { editor, dispatched, doc: () => state.doc };
}

const localVoice = { lang: "hr-HR", name: "Ogledni", voiceURI: "lokalni", localService: true };

function fakeSpeech(voices: SpeechVoice[] = [localVoice]) {
  const spoken: (SpeechUtteranceLike & { text: string })[] = [];
  const calls: string[] = [];
  class Utterance {
    lang = ""; rate = 1; voice = null; onstart: (() => void) | null = null; onend: (() => void) | null = null; onerror: (() => void) | null = null;
    constructor(public text: string) {}
  }
  const host: ReadAloudHost = {
    SpeechSynthesisUtterance: Utterance as never,
    speechSynthesis: {
      speak: (u) => { calls.push("speak"); spoken.push(u as never); },
      cancel: () => calls.push("cancel"), pause: () => calls.push("pause"), resume: () => calls.push("resume"), getVoices: () => voices,
    },
  };
  return { host, spoken, calls };
}

describe("what is read", () => {
  it("reads the paragraph with the cursor, the selection, and the whole work with line breaks between blocks", () => {
    const { editor } = fakeEditor(3);
    expect(sourceOfScope(editor.state, "paragraph")?.text).toBe("Prva rečenica. Druga rečenica.");
    expect(sourceOfScope(editor.state, "work")?.text).toBe("Prva rečenica. Druga rečenica.\nTreći odlomak.");
    const sel = fakeEditor(2, 6).editor;
    expect(sourceOfScope(sel.state, "selection")?.text).toBe("rva ");
  });
  it("has no selection range for a collapsed cursor and nothing to read in an empty paragraph", () => {
    const { editor } = fakeEditor(3);
    expect(scopeRange(editor.state, "selection")).toBeNull();
  });
  it("maps a sentence of the read text back to document positions", () => {
    const { editor } = fakeEditor(3);
    const source = sourceOfScope(editor.state, "work")!;
    const range = docRangeOf(source, 15, 29)!;
    expect(editor.state.doc.textBetween(range.from, range.to)).toBe("Druga rečenica");
    const second = docRangeOf(source, 31, 45)!;
    expect(editor.state.doc.textBetween(second.from, second.to)).toBe("Treći odlomak.");
  });
});

describe("reading in the editor", () => {
  it("reading a selection does not change the document and never dispatches a document change", () => {
    const { editor, dispatched, doc: now } = fakeEditor(2, 6);
    const before = now();
    const { host, spoken } = fakeSpeech();
    const reading = createEditorReading(editor as never, host);
    expect(reading.read("selection")).toBe(true);
    expect(spoken.map((u) => u.text)).toEqual(["rva"]);
    spoken[0]!.onstart?.();
    expect(READ_ALOUD_KEY.getState(editor.state)!.find().length).toBe(1);
    spoken[0]!.onend?.();
    expect(READ_ALOUD_KEY.getState(editor.state)!.find().length).toBe(0);
    expect(now().eq(before)).toBe(true);
    expect(dispatched.length).toBeGreaterThan(0);
    expect(dispatched.every((d) => !d.docChanged)).toBe(true);
  });
  it("highlights the sentence being read and clears it when stopped", () => {
    const { editor } = fakeEditor(3);
    const { host, spoken, calls } = fakeSpeech();
    const reading = createEditorReading(editor as never, host);
    reading.read("paragraph");
    spoken[0]!.onstart?.();
    const found = READ_ALOUD_KEY.getState(editor.state)!.find()[0]!;
    expect(editor.state.doc.textBetween(found.from, found.to)).toBe("Prva rečenica.");
    reading.pause();
    expect(reading.snapshot().state).toBe("paused");
    reading.resume();
    reading.stop(); // what Escape does
    expect(calls).toContain("cancel");
    expect(reading.snapshot()).toMatchObject({ state: "idle", notice: "stopped" });
    expect(READ_ALOUD_KEY.getState(editor.state)!.find().length).toBe(0);
  });
  it("wakes a paused synthesiser when a new reading starts or the paused one is stopped", () => {
    const { editor } = fakeEditor(3);
    const { host, calls } = fakeSpeech();
    const reading = createEditorReading(editor as never, host);
    reading.read("paragraph");
    reading.pause();
    reading.read("work"); // another scope while paused
    expect(calls.slice(calls.indexOf("pause"))).toEqual(["pause", "cancel", "resume", "speak"]);
    reading.pause();
    calls.length = 0;
    reading.stop();
    expect(calls).toEqual(["cancel", "resume"]);
  });
  it("shows a message, not an error, in an unsupported browser", () => {
    const { editor } = fakeEditor(3);
    const reading = createEditorReading(editor as never, {});
    expect(reading.snapshot()).toMatchObject({ state: "unsupported", notice: "unsupported" });
    expect(reading.read("work")).toBe(false);
    expect(reading.snapshot().notice).toBe("unsupported");
    expect(readAloudEntries("unsupported").filter((e) => e.kind === "item").every((e) => (e as { disabled?: boolean }).disabled)).toBe(true);
  });
  it("says there is no text for an empty selection or paragraph and speaks nothing", () => {
    const { host, spoken } = fakeSpeech();
    const collapsed = createEditorReading(fakeEditor(3).editor as never, host);
    expect(collapsed.read("selection")).toBe(false);
    expect(collapsed.snapshot().notice).toBe("noSelection");
    const emptyPara = createEditorReading(fakeEditor(doc.content.size - 1).editor as never, host);
    expect(emptyPara.read("paragraph")).toBe(false);
    expect(emptyPara.snapshot().notice).toBe("noText");
    expect(spoken).toEqual([]);
  });
  it("says a local Croatian voice is needed, each time, and sends the text to no network voice", () => {
    const { host, spoken } = fakeSpeech([{ lang: "hr-HR", name: "Mrežni", voiceURI: "mrezni", localService: false }]);
    const reading = createEditorReading(fakeEditor(3).editor as never, host);
    expect(reading.read("work")).toBe(false);
    expect(reading.snapshot()).toMatchObject({ state: "idle", notice: "noVoice", refused: 1 });
    expect(reading.read("work")).toBe(false);
    expect(reading.snapshot().refused).toBe(2);
    expect(spoken).toEqual([]);
  });
  it("offers pause only while reading, resume only while paused", () => {
    const ids = (s: Parameters<typeof readAloudEntries>[0]) => readAloudEntries(s).filter((e) => e.kind === "item" && !(e as { disabled?: boolean }).disabled).map((e) => (e as { id: string }).id);
    expect(ids("idle")).toEqual(["paragraph", "selection", "work", "voice"]);
    expect(ids("reading")).toEqual(["paragraph", "selection", "work", "pause", "stop", "voice"]);
    expect(ids("paused")).toEqual(["paragraph", "selection", "work", "resume", "stop", "voice"]);
  });
});

describe("ReadAloudHost wiring", () => {
  function bound() {
    const base = fakeEditor(3);
    const listeners: Record<string, (() => void)[]> = {};
    const plugins: unknown[] = [];
    const removed: unknown[] = [];
    const editor = Object.assign(base.editor, {
      registerPlugin: (p: unknown) => { plugins.push(p); },
      unregisterPlugin: (k: unknown) => { removed.push(k); },
      on: (e: string, fn: () => void) => { (listeners[e] ??= []).push(fn); },
      off: (e: string, fn: () => void) => { listeners[e] = (listeners[e] ?? []).filter((f) => f !== fn); },
    });
    const { host } = fakeSpeech();
    const reading = createEditorReading(editor as never, host);
    // The Escape stack itself, with a used key and a background layer, is tested in esc-layers.dom.test.tsx.
    const layers: { close: () => void; options: unknown }[] = [];
    const unbind = bindReading(editor as never, reading, (close, options) => {
      const layer = { close, options };
      layers.push(layer);
      return () => { layers.splice(layers.indexOf(layer), 1); };
    });
    const escape = () => layers.at(-1)?.close();
    return { editor, listeners, plugins, removed, reading, unbind, escape, layers };
  }

  it("stops the reading on Escape as a background layer, which gives way to a menu or dialog that uses the key", () => {
    const { reading, escape, layers } = bound();
    expect(layers).toHaveLength(0);
    reading.read("paragraph");
    expect(layers.map((l) => l.options)).toEqual([{ background: true, returnTo: false }]);
    escape();
    expect(reading.snapshot()).toMatchObject({ state: "idle", notice: "stopped" });
    expect(layers).toHaveLength(0);
  });
  it("stops the reading when the text is edited", () => {
    const { reading, listeners } = bound();
    reading.read("work");
    listeners.update!.forEach((fn) => fn());
    expect(reading.snapshot().state).toBe("idle");
  });
  it("registers the plugin and removes plugin, listeners and reading on cleanup", () => {
    const { reading, plugins, removed, listeners, unbind, escape, layers } = bound();
    expect(plugins.length).toBe(1);
    reading.read("work");
    unbind();
    expect(removed).toEqual([READ_ALOUD_KEY]);
    expect(listeners.update).toEqual([]);
    expect(reading.snapshot().state).toBe("idle");
    expect(layers).toHaveLength(0);
    escape(); // no layer left: nothing throws, nothing changes
  });
  it("words the live region from the state", () => {
    expect(statusText({ state: "idle", notice: null, refused: 0 })).toBe("");
    expect(statusText({ state: "reading", notice: null, refused: 0 })).toBe("Čitanje u tijeku");
    expect(statusText({ state: "paused", notice: null, refused: 0 })).toBe("Čitanje je na pauzi");
    expect(statusText({ state: "unsupported", notice: "unsupported", refused: 0 })).toBe("Ovaj preglednik ne podržava čitanje naglas.");
    expect(statusText({ state: "idle", notice: "noVoice", refused: 1 })).toContain("lokalni hrvatski glas");
  });
});
