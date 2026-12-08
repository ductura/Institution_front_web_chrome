// @vitest-environment jsdom
// Daniel 7. 12. ("slova kasne"): the panels read the text right after the frame that draws a lone change and once typing pauses after
// the changes that follow it closely; a move of the cursor is read at once unless a read of the text still waits.
import type { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TEXT_READ_DELAY_MS, afterTyping, useEditorRead } from "../../../../../../src/components/editor/use-editor-read.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** One frame of the fake clock (16 ms) and the task after it: a lone change is read once the letter is drawn. */
const FRAME_MS = 20;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(10_000);
  // jsdom draws its frames on the real clock: here a frame is 16 ms of the fake one.
  vi.stubGlobal("requestAnimationFrame", (draw: FrameRequestCallback) => setTimeout(() => draw(Date.now()), 16) as unknown as number);
  vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("afterTyping", () => {
  it("reads a lone change after the frame that draws it and the close ones after the pause, once", () => {
    const read = vi.fn();
    const reads = afterTyping(read);
    reads.textChanged();
    expect(read).not.toHaveBeenCalled();
    vi.advanceTimersByTime(FRAME_MS);
    expect(read).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 5; i += 1) { vi.advanceTimersByTime(50); reads.textChanged(); }
    expect(read).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(TEXT_READ_DELAY_MS - 1);
    expect(read).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("reads other changes at once, but not while a read of the text waits", () => {
    const read = vi.fn();
    const reads = afterTyping(read);
    reads.otherChanged();
    expect(read).toHaveBeenCalledTimes(1);
    reads.textChanged();
    reads.otherChanged();
    expect(read).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(FRAME_MS);
    expect(read).toHaveBeenCalledTimes(2);
    reads.textChanged();
    vi.advanceTimersByTime(50);
    reads.textChanged();
    reads.otherChanged();
    expect(read).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(TEXT_READ_DELAY_MS);
    expect(read).toHaveBeenCalledTimes(3);
  });

  it("now reads at once and drops the waiting read; cancel drops it without reading", () => {
    const read = vi.fn();
    const reads = afterTyping(read);
    reads.textChanged();
    vi.advanceTimersByTime(50);
    reads.textChanged();
    reads.now();
    expect(read).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(TEXT_READ_DELAY_MS);
    expect(read).toHaveBeenCalledTimes(2);
    reads.textChanged();
    reads.cancel();
    vi.advanceTimersByTime(TEXT_READ_DELAY_MS);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("still reads once the letters stop when the clock stands still (a fixed test clock)", () => {
    vi.spyOn(Date, "now").mockReturnValue(10_000);
    const read = vi.fn();
    const reads = afterTyping(read);
    reads.textChanged();
    vi.advanceTimersByTime(FRAME_MS);
    expect(read).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 5; i += 1) { vi.advanceTimersByTime(50); reads.textChanged(); }
    expect(read).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2 * TEXT_READ_DELAY_MS);
    expect(read).toHaveBeenCalledTimes(2);
  });
});

describe("useEditorRead", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

  function fakeEditor(text: string) {
    const listeners = new Set<(e: { transaction: { docChanged: boolean } }) => void>();
    const editor = {
      isDestroyed: false,
      text,
      on: (_: string, l: (e: { transaction: { docChanged: boolean } }) => void) => listeners.add(l),
      off: (_: string, l: (e: { transaction: { docChanged: boolean } }) => void) => listeners.delete(l),
      type(next: string) { editor.text = next; for (const l of listeners) l({ transaction: { docChanged: true } }); },
    };
    return editor;
  }

  it("draws the panel once a run of letters pauses, not after each one", () => {
    const editor = fakeEditor("a");
    const seen: string[] = [];
    function Panel() {
      const text = useEditorRead(editor as unknown as Editor, (e) => (e as unknown as { text: string }).text, "");
      seen.push(text);
      return null;
    }
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(h(Panel)));
    expect(seen.at(-1)).toBe("a");
    act(() => editor.type("ab"));
    expect(seen.at(-1)).toBe("a");
    act(() => { vi.advanceTimersByTime(FRAME_MS); });
    expect(seen.at(-1)).toBe("ab");
    const drawn = seen.length;
    act(() => { for (const next of ["abc", "abcd", "abcde"]) { vi.advanceTimersByTime(40); editor.type(next); } });
    expect(seen.length).toBe(drawn);
    act(() => { vi.advanceTimersByTime(TEXT_READ_DELAY_MS); });
    expect(seen.at(-1)).toBe("abcde");
    expect(seen.length).toBe(drawn + 1);
  });
});
