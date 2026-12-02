// @vitest-environment jsdom
// ED-CIJELI: the palette's Posebni znak, Pomoć u tekstu, Prvi koraci and Prilagodi (prototype toolbar2.js CMD).
// Prilagodi asks the toolbar through its own event; the grey Pomoć u tekstu says why. Invented text.
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";

import { TOOLBAR_REQUEST_EVENT } from "./toolbar-request";
import { paletteActions } from "./palette";

function editorWith(editable: boolean) {
  return new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2(), editable, content: {
    type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4" }, content: [{ type: "text", text: "Izmišljen tekst." }] }] } });
}
const find = (editor: Editor, id: string) => paletteActions(editor as never, () => {}).find((a) => a.id === id);

afterEach(() => { vi.useRealTimers(); });

describe("palette toolbar items (ED-CIJELI)", () => {
  it("lists the items, and Promijeni pomoć u tekstu asks for the writing help view once the palette has closed", () => {
    vi.useFakeTimers();
    const editor = editorWith(true);
    for (const id of ["specialChar", "textHelp", "firstSteps", "customise", "aiDeclaration"]) expect(find(editor, id), id).toBeDefined();
    const help = find(editor, "textHelp")!;
    expect(help.label).toBe("Promijeni pomoć u tekstu");
    expect(help.disabled).toBe(false);
    const got: unknown[] = [];
    const on = (event: Event) => { got.push((event as CustomEvent<unknown>).detail); event.preventDefault(); };
    document.addEventListener("ductura:editor-help", on);
    help.run!();
    vi.runAllTimers();
    document.removeEventListener("ductura:editor-help", on);
    expect(got).toEqual(["writing"]);
  });

  it("leaves Posebni znak out for a work that cannot be written in", () => {
    expect(find(editorWith(false), "specialChar")).toBeUndefined();
  });

  it("lists the comment steps, Sadržaj na listu and Diktiraj grey, each with its reason, and Pravopis grey without a checker", () => {
    const editor = editorWith(true);
    for (const [id, label] of [["nextComment", "Sljedeći komentar"], ["prevComment", "Prethodni komentar"], ["sheetToc", "Sadržaj na listu"], ["dictate", "Diktiraj"]]) {
      const item = find(editor, id)!;
      expect(item.label).toBe(label);
      expect(item.disabled).toBe(true);
      expect(item.hint).toBeTruthy();
    }
    expect(find(editor, "spellingToggle")!.disabled).toBe(true);
    expect(find(editor, "spellingNext")!.disabled).toBe(true);
  });

  it("asks the toolbar to open its customising once the palette has closed", () => {
    vi.useFakeTimers();
    const editor = editorWith(true);
    const got: unknown[] = [];
    const on = (event: Event) => { got.push((event as CustomEvent<unknown>).detail); event.preventDefault(); };
    document.addEventListener(TOOLBAR_REQUEST_EVENT, on);
    find(editor, "customise")!.run!();
    vi.runAllTimers();
    document.removeEventListener(TOOLBAR_REQUEST_EVENT, on);
    expect(got).toEqual(["customise"]);
  });
});
