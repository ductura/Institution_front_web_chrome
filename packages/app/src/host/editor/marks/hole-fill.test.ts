// @vitest-environment jsdom
// ED-OGL-4 "Dopuni mjesto". Invented text.
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { createEditorExtensionsV4, NODE_ID_ATTRIBUTE } from "../../../../../editor-core/src/editor/schema";
import { fillHole, hasHoleToFill } from "./hole-fill";
import { holeContext, readHoleNote, saveHoleNote } from "./hole-note";
import { holePlaces } from "./marks-model";

let editor: Editor | null = null;
afterEach(() => { editor?.destroy(); editor = null; });

const make = (text: string) => {
  editor = new Editor({
    element: document.createElement("div"), extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [{ type: "paragraph", attrs: { [NODE_ID_ATTRIBUTE]: "00000000-0000-4000-8000-000000000001" }, content: [{ type: "text", text }] }] },
  });
  return editor;
};
const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m }; };

describe("Dopuni mjesto", () => {
  it("replaces the place the caret is in and drops its note", () => {
    const e = make("Broj sati iznosi [?] prema planu.");
    const store = memory();
    expect(hasHoleToFill(e)).toBe(true);
    const from = e.getText().indexOf("[?]") + 1;
    e.commands.setTextSelection(from + 1);
    const context = holeContext(e.state.doc, holePlaces(e.state.doc)[0]!);
    saveHoleNote(store, "w1", context, { note: "Provjeriti", link: "" });
    expect(readHoleNote(store, "w1", context).note).toBe("Provjeriti");
    expect(fillHole(e, " 45 ", store, "w1")).toBe(true);
    expect(e.getText()).toBe("Broj sati iznosi 45 prema planu.");
    expect(hasHoleToFill(e)).toBe(false);
    expect(readHoleNote(store, "w1", context)).toEqual({ note: "", link: "" });
  });
  it("takes the next place after the caret, and refuses an empty text or a work without places", () => {
    const e = make("Prvo [?] pa drugo [?] kraj.");
    e.commands.setTextSelection(1);
    expect(fillHole(e, "   ", null, "")).toBe(false);
    expect(fillHole(e, "A", null, "")).toBe(true);
    expect(e.getText()).toBe("Prvo A pa drugo [?] kraj.");
    const none = make("Bez mjesta.");
    expect(fillHole(none, "A", null, "")).toBe(false);
  });
});
