// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";

import { headingOfKey, listenHeadingKey } from "./heading-key";

// NAR-6: the Croatian Windows layout. Invented text.
const press = (over: Partial<KeyboardEventInit>) =>
  new KeyboardEvent("keydown", { key: "~", code: "Digit1", ctrlKey: true, altKey: true, bubbles: true, cancelable: true, ...over });

let editor: Editor | null = null;
afterEach(() => { editor?.destroy(); editor = null; });

describe("heading keys by the physical key (NAR-6)", () => {
  it("reads Ctrl+Alt+0–3 by the key, not the character it would type", () => {
    expect(headingOfKey(press({ code: "Digit0", key: "˝" }), false)).toBe("paragraph");
    expect(headingOfKey(press({}), false)).toBe("heading1");
    expect(headingOfKey(press({ code: "Digit3", key: "^" }), false)).toBe("heading3");
  });

  it("leaves typing and the editor's own keys alone", () => {
    expect(headingOfKey(press({ modifierAltGraph: true }), false)).toBeNull();
    expect(headingOfKey(press({ key: "Dead", code: "Digit2" }), false)).toBeNull();
    expect(headingOfKey(press({ key: "1" }), false)).toBeNull();
    expect(headingOfKey(press({ ctrlKey: false }), false)).toBeNull();
    expect(headingOfKey(press({ shiftKey: true }), false)).toBeNull();
    expect(headingOfKey(press({ code: "Digit4" }), false)).toBeNull();
    expect(headingOfKey(press({}), true)).toBeNull();
  });

  it("runs once on the editor's text and takes the key", () => {
    editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2(), content: {
      type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2" }, content: [{ type: "text", text: "Ogledni naslov." }] }] } });
    const got: string[] = [];
    const stop = listenHeadingKey(editor, (style) => got.push(style), false);
    const event = press({});
    editor.view.dom.dispatchEvent(event);
    expect(got).toEqual(["heading1"]);
    expect(event.defaultPrevented).toBe(true);
    stop();
    editor.view.dom.dispatchEvent(press({}));
    expect(got).toHaveLength(1);
  });
});
