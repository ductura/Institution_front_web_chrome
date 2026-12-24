import { Editor } from "@tiptap/core";
import { undoDepth } from "@tiptap/pm/history";
import { EditorState, type Transaction } from "@tiptap/pm/state";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensions, NODE_ID_ATTRIBUTE, SourceObserver, sourceOfChange, tiptapToCanonical } from "@/editor";

import { KeyPaceWatch, PACE_BOUND_MS, PACE_RUN } from "./key-pace-watch";
import { canonicalTextBlocks, originOfChange, OriginTracker } from "./origin-tracker";

/**
 * ED-NEMOGUC-UNOS-WEB: the kind of origin of keys typed at a given timing, through the path the sheet uses
 * (`LocalDocument`): the source observer, the key pace watch, the evidence source and the origin tracker. Each key
 * is one browser task. Invented text and invented rhythms only.
 */

const BLOCK = "dddddddd-0000-4000-8000-dddddddddddd";
const START = "Ogledni uvod ";

type Fake = Record<string, unknown> & { isTrusted: boolean };

function writing() {
  const editor = new Editor({
    element: null,
    extensions: createEditorExtensions(),
    content: { type: "doc", content: [{ type: "paragraph", attrs: { [NODE_ID_ATTRIBUTE]: BLOCK }, content: [{ type: "text", text: START }] }] },
  });
  let state = EditorState.create({ schema: editor.schema, doc: editor.state.doc, plugins: editor.extensionManager.plugins });
  const observer = new SourceObserver();
  const pace = new KeyPaceWatch();
  const tracker = new OriginTracker();

  const fire = (type: string, init: Fake): void => {
    const event = { type, preventDefault: vi.fn(), ...init };
    for (const plugin of [observer.plugin, pace.plugin]) {
      const props = plugin.props as { handleKeyDown?: (v: null, e: unknown) => boolean; handleDOMEvents?: Record<string, (v: null, e: unknown) => boolean> };
      const handler = type === "keydown" ? props.handleKeyDown : props.handleDOMEvents?.[type];
      if (handler) expect(handler.call(plugin, null, event)).toBe(false);
    }
    expect(event.preventDefault).not.toHaveBeenCalled();
  };

  const apply = (build: (current: EditorState) => Transaction): void => {
    const result = state.applyTransaction(build(state));
    state = result.state;
    const all = result.transactions;
    const seen = observer.take(all);
    tracker.apply(all, originOfChange(all, sourceOfChange(all, seen), seen.composing, pace.impossible), undoDepth(state));
  };
  const endOfBlock = (): number => state.doc.firstChild!.nodeSize - 1;
  const endTask = (): void => { vi.advanceTimersByTime(1); };

  /** The keydown of a character key at `at` and the text it types, in one task. */
  const down = (key: string, at: number, extra: Partial<Fake> = {}, task = true): void => {
    fire("keydown", { isTrusted: true, key, code: `Key${key.toUpperCase()}`, timeStamp: at, isComposing: false, ...extra });
    fire("beforeinput", { isTrusted: true, inputType: "insertText", data: key });
    apply((current) => current.tr.insertText(key, endOfBlock()));
    if (task) endTask();
  };
  const up = (key: string, at: number): void => {
    fire("keyup", { isTrusted: true, key, code: `Key${key.toUpperCase()}`, timeStamp: at });
    endTask();
  };
  /** A key that types nothing (Shift, Caps Lock), pressed and released. */
  const other = (key: string, at: number): void => {
    fire("keydown", { isTrusted: true, key, code: key, timeStamp: at, isComposing: false });
    endTask();
    fire("keyup", { isTrusted: true, key, code: key, timeStamp: at + 1 });
    endTask();
  };
  /** Each key down at `start + i * gap` and up `hold` later, one after another. */
  const typeAt = (text: string, start: number, gap: number, hold: number): void => {
    [...text].forEach((key, i) => {
      down(key, start + i * gap);
      up(key, start + i * gap + hold);
    });
  };

  const runs = (): [string, string][] => {
    const canonical = tiptapToCanonical(state.doc.toJSON() as Parameters<typeof tiptapToCanonical>[0]);
    if (!canonical.ok) throw new Error("test document is not canonical");
    const chars = Array.from(state.doc.textContent);
    return tracker.segmentsFor(canonicalTextBlocks(canonical.doc)).map((s) => [chars.slice(s.start, s.end).join(""), s.kind]);
  };

  return { fire, down, up, other, typeAt, runs, pace };
}

const TEXT = "ogledna recenica za probu";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe("key pace (ED-NEMOGUC-UNOS-WEB)", () => {
  it("a run of keys each down within the bound of the one before: the keys from the one that completes the run are unknown input", () => {
    const w = writing();
    w.typeAt(TEXT, 1000, 2, 1);
    expect(w.runs()).toEqual([[TEXT.slice(0, PACE_RUN), "typed"], [TEXT.slice(PACE_RUN), "unknown_input"]]);
  });

  it("keys at the bound itself still count, one past it does not", () => {
    const at = writing();
    at.typeAt(TEXT, 1000, PACE_BOUND_MS, PACE_BOUND_MS);
    expect(at.runs()[1]).toEqual([TEXT.slice(PACE_RUN), "unknown_input"]);
    const past = writing();
    past.typeAt(TEXT, 1000, PACE_BOUND_MS + 1, 1);
    expect(past.runs()).toEqual([[TEXT, "typed"]]);
  });

  it("ordinary typing stays typed", () => {
    const w = writing();
    w.typeAt(TEXT, 1000, 140, 75);
    expect(w.runs()).toEqual([[TEXT, "typed"]]);
  });

  it("keys with no hold but ordinary time between them (an on-screen keyboard that sends keys) stay typed", () => {
    const w = writing();
    w.typeAt(TEXT, 1000, 400, 0);
    expect(w.runs()).toEqual([[TEXT, "typed"]]);
  });

  it("keys down within the bound count whether or not the one before was released", () => {
    const held = writing();
    [...TEXT].forEach((key, i) => {
      held.down(key, 1000 + i * 2);
      if (i > 0) held.up(TEXT[i - 1]!, 1000 + i * 2 + 1);
    });
    expect(held.runs()).toEqual([[TEXT.slice(0, PACE_RUN), "typed"], [TEXT.slice(PACE_RUN), "unknown_input"]]);
    const noUp = writing();
    [...TEXT].forEach((key, i) => noUp.down(key, 1000 + i * 2));
    expect(noUp.runs()).toEqual([[TEXT.slice(0, PACE_RUN), "typed"], [TEXT.slice(PACE_RUN), "unknown_input"]]);
  });

  it("a release with another key's code or an untrusted release changes nothing", () => {
    const w = writing();
    [...TEXT].forEach((key, i) => {
      w.down(key, 1000 + i * 2);
      w.fire("keyup", { isTrusted: i % 2 === 0, key: "x", code: "KeyQ", timeStamp: 1000 + i * 2 + 1 });
    });
    expect(w.runs()).toEqual([[TEXT.slice(0, PACE_RUN), "typed"], [TEXT.slice(PACE_RUN), "unknown_input"]]);
  });

  it("rollover at a human pace stays typed", () => {
    const w = writing();
    [...TEXT].forEach((key, i) => {
      w.down(key, 1000 + i * 60);
      if (i > 0) w.up(TEXT[i - 1]!, 1000 + i * 60 + 20);
    });
    expect(w.runs()).toEqual([[TEXT, "typed"]]);
  });

  it("a key that types nothing (Shift, Caps Lock) ends the run", () => {
    const w = writing();
    [...TEXT].forEach((key, i) => {
      if (i % (PACE_RUN - 1) === 0) w.other(i % 2 === 0 ? "Shift" : "CapsLock", 1000 + i * 10);
      w.down(key, 1000 + i * 10 + 2);
      w.up(key, 1000 + i * 10 + 3);
    });
    expect(w.runs()).toEqual([[TEXT, "typed"]]);
  });

  it("an auto-repeat of a held key counts as nothing", () => {
    const w = writing();
    w.down("o", 1000);
    for (let i = 1; i <= 3 * PACE_RUN; i++) w.down("o", 1000 + i, { repeat: true });
    w.up("o", 1000 + 3 * PACE_RUN + 1);
    expect(w.runs()).toEqual([["o".repeat(3 * PACE_RUN + 1), "typed"]]);
  });

  it("a repeat marked on a key other than the one down counts like any key", () => {
    const w = writing();
    [...TEXT].forEach((key, i) => w.down(key, 1000 + i * 2, { repeat: i > 0 && key !== TEXT[i - 1] }));
    expect(w.runs()).toEqual([[TEXT.slice(0, PACE_RUN), "typed"], [TEXT.slice(PACE_RUN), "unknown_input"]]);
  });

  it("an untrusted key or a blur ends the run", () => {
    const untrusted = writing();
    [...TEXT].forEach((key, i) => {
      if (i % (PACE_RUN - 1) === 0) untrusted.fire("keydown", { isTrusted: false, key: "x", code: "KeyX", timeStamp: 1000 + i * 2 - 1 });
      untrusted.down(key, 1000 + i * 2);
    });
    expect(untrusted.runs()).toEqual([[TEXT, "typed"]]);
    const blurred = writing();
    [...TEXT].forEach((key, i) => {
      if (i % (PACE_RUN - 1) === 0) blurred.fire("blur", { isTrusted: true });
      blurred.down(key, 1000 + i * 2);
    });
    expect(blurred.runs()).toEqual([[TEXT, "typed"]]);
  });

  it("the mark ends with the key that completed the run: the next key, even before its task ends, is unmarked", () => {
    for (const next of [{ key: "Enter", code: "Enter" }, { key: "x", code: "KeyX" }]) {
      const w = writing();
      const keys = [...TEXT.slice(0, PACE_RUN + 1)];
      keys.forEach((key, i) => w.down(key, 1000 + i * 2, {}, i < keys.length - 1));
      expect(w.pace.impossible).toBe(true);
      w.fire("keydown", { isTrusted: true, ...next, timeStamp: 1000 + keys.length * 2 + 200, isComposing: false });
      expect(w.pace.impossible).toBe(false);
    }
  });

  it("after a run, ordinary typing is typed again", () => {
    const w = writing();
    w.typeAt(TEXT, 1000, 2, 1);
    w.typeAt(" kraj", 5000, 150, 80);
    expect(w.runs()).toEqual([[TEXT.slice(0, PACE_RUN), "typed"], [TEXT.slice(PACE_RUN), "unknown_input"], [" kraj", "typed"]]);
  });

  it("only text from a key is affected: the mark never makes other text typed or changes another source", () => {
    expect(originOfChange([], "paste", false, true)).toBe("pasted_unknown");
    expect(originOfChange([], "editor", false, false)).toBe("typed");
    expect(originOfChange([], "editor", false, true)).toBe("unknown_input");
  });
});
