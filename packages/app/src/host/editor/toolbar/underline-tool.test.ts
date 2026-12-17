// @vitest-environment jsdom
import type { Editor } from "@tiptap/core";
import { describe, expect, it, vi } from "vitest";
import { hasUnderline, listenUnderlineKey, toggleUnderline } from "./underline-tool";

function setup() {
  const root = document.createElement("div");
  const run = vi.fn();
  const toggleMark = vi.fn(() => ({ run }));
  const focus = vi.fn(() => ({ toggleMark }));
  const source = {
    view: { dom: root }, schema: { marks: { underline: {} } },
    isEditable: true, isDestroyed: false, chain: () => ({ focus }),
  };
  return { root, run, focus, toggleMark, source, editor: source as unknown as Editor };
}

describe("student underline", () => {
  it("requires the server flag, confirmed v4 and the installed mark", () => {
    const { editor, source, run } = setup();
    expect(hasUnderline(null, true, 4)).toBe(false);
    expect(hasUnderline(editor, true, 4)).toBe(true);
    toggleUnderline(editor, false, 4);
    toggleUnderline(editor, true, 3);
    toggleUnderline(editor, true);
    Reflect.deleteProperty(source.schema.marks, "underline");
    toggleUnderline(editor, true, 4);
    expect(run).not.toHaveBeenCalled();
  });

  it("keeps the selection and checks write access at invocation", () => {
    const { editor, source, focus, toggleMark, run } = setup();
    toggleUnderline(editor, true, 4);
    expect(focus).toHaveBeenCalledWith();
    expect(toggleMark).toHaveBeenCalledWith("underline");
    source.isEditable = false;
    toggleUnderline(editor, true, 4);
    source.isEditable = true;
    source.isDestroyed = true;
    toggleUnderline(editor, true, 4);
    expect(run).toHaveBeenCalledOnce();
  });

  it("handles Mod+U once only in the live editor and releases the shortcut on unmount", () => {
    const { editor, root, source } = setup();
    const toggle = vi.fn();
    const stop = listenUnderlineKey(editor, toggle);
    expect(root.dataset.underlineShortcut).toBe("true");
    const press = (init: KeyboardEventInit, target: HTMLElement = root) => target.dispatchEvent(
      new KeyboardEvent("keydown", { key: "u", bubbles: true, cancelable: true, ...init }),
    );
    expect(press({ ctrlKey: true })).toBe(false);
    expect(press({ metaKey: true })).toBe(false);
    press({ ctrlKey: true, shiftKey: true });
    press({ ctrlKey: true, repeat: true });
    press({ ctrlKey: true, isComposing: true });
    press({ ctrlKey: true }, root.appendChild(document.createElement("input")));
    source.isEditable = false;
    press({ ctrlKey: true });
    source.isEditable = true;
    stop();
    expect(root.dataset.underlineShortcut).toBeUndefined();
    expect(press({ ctrlKey: true })).toBe(true);
    expect(toggle).toHaveBeenCalledTimes(2);
  });
});
