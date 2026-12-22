// @vitest-environment jsdom
// ED-CIJELI: the palette's Posebni znak, Pomoć u tekstu, Vodič and Prilagodi (prototype toolbar2.js CMD).
// Prilagodi asks the toolbar through its own event; the grey Pomoć u tekstu says why. Invented text.
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV2, createEditorExtensionsV4 } from "@/editor";

import { offerToolbarAction } from "../../../../packages/app/src/host/editor/toolbar/palette-request";
import { TOOLBAR_REQUEST_EVENT } from "./toolbar-request";
import { wantedOglView } from "./ogl-view-request";
import { paletteActions } from "./palette";

function editorWith(editable: boolean, v4 = false) {
  return new Editor({ element: document.createElement("div"), extensions: v4 ? createEditorExtensionsV4() : createEditorExtensionsV2(), editable, content: {
    type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4" }, content: [{ type: "text", text: "Ogledni tekst." }] }] } });
}
const find = (editor: Editor, id: string) => paletteActions(editor as never, () => {}).find((a) => a.id === id);

afterEach(() => { vi.useRealTimers(); });

describe("palette toolbar items (ED-CIJELI)", () => {
  it("offers a numbered list only in a supporting writable document and rechecks editability on use", () => {
    const legacy = editorWith(true);
    const current = editorWith(true, true);
    try {
      expect(find(legacy, "numberedList")).toBeUndefined();
      const item = find(current, "numberedList")!;
      expect(item.label).toBe("Numerirani popis");
      expect(item.disabled).toBe(false);
      item.run!();
      expect(current.isActive("orderedItem")).toBe(true);
      item.run!();
      expect(current.isActive("paragraph")).toBe(true);
      current.setEditable(false);
      expect(find(current, "numberedList")).toBeUndefined();
      item.run!();
      expect(current.isActive("paragraph")).toBe(true);
      expect(current.getText()).toBe("Ogledni tekst.");
    } finally {
      current.destroy();
      legacy.destroy();
    }
  });

  it("lists the items, and Pomoć u tekstu asks for the writing help view once the palette has closed", () => {
    vi.useFakeTimers();
    const editor = editorWith(true);
    for (const id of ["specialChar", "textHelp", "firstSteps", "customise", "aiDeclaration"]) expect(find(editor, id), id).toBeDefined();
    const help = find(editor, "textHelp")!;
    expect(help.label).toBe("Pomoć u tekstu");
    expect(help.disabled).toBe(false);
    const got: unknown[] = [];
    const on = (event: Event) => { got.push((event as CustomEvent<unknown>).detail); event.preventDefault(); };
    document.addEventListener("ductura:editor-help", on);
    help.run!();
    vi.runAllTimers();
    document.removeEventListener("ductura:editor-help", on);
    expect(got).toEqual(["writing"]);
  });

  it("Pomoć u tekstu opens the sample's Smjernice za pisanje where the page has that window", () => {
    vi.useFakeTimers();
    const editor = editorWith(true);
    const help: unknown[] = [];
    const onHelp = () => { help.push(1); };
    const host = (event: Event) => { if ((event as CustomEvent<unknown>).detail === "oglViews") event.preventDefault(); };
    document.addEventListener("ductura:editor-dialog", host);
    document.addEventListener("ductura:editor-help", onHelp);
    find(editor, "textHelp")!.run!();
    vi.runAllTimers();
    document.removeEventListener("ductura:editor-help", onHelp);
    document.removeEventListener("ductura:editor-dialog", host);
    editor.destroy();
    expect(wantedOglView()).toBe("helpWriting");
    expect(help).toEqual([]);
  });

  it("Priprema za obranu opens its window, and the work panel where the page has none", () => {
    vi.useFakeTimers();
    const editor = editorWith(true);
    const host = (event: Event) => { if ((event as CustomEvent<unknown>).detail === "oglViews") event.preventDefault(); };
    document.addEventListener("ductura:editor-dialog", host);
    find(editor, "defenceSkeleton")!.run!();
    vi.runAllTimers();
    document.removeEventListener("ductura:editor-dialog", host);
    editor.destroy();
    expect(wantedOglView()).toBe("defense");
  });

  it("leaves Posebni znak out for a work that cannot be written in", () => {
    expect(find(editorWith(false), "specialChar")).toBeUndefined();
  });

  it.each([["nextComment", "Sljedeći komentar", 1], ["prevComment", "Prethodni komentar", -1]] as const)(
    "%s opens the comments group and asks the card to step once the palette has closed", (id, label, by) => {
      vi.useFakeTimers();
      const editor = editorWith(true);
      const item = find(editor, id)!;
      expect(item.label).toBe(label);
      expect(item.disabled).toBeFalsy();
      const got: unknown[] = [];
      const onPanel = (event: Event) => { got.push(["panel", (event as CustomEvent<unknown>).detail]); };
      const onStep = (event: Event) => { got.push(["step", (event as CustomEvent<unknown>).detail]); };
      document.addEventListener("ductura:open-panel", onPanel);
      document.addEventListener("ductura:comment-step", onStep);
      item.run!();
      vi.runAllTimers();
      document.removeEventListener("ductura:open-panel", onPanel);
      document.removeEventListener("ductura:comment-step", onStep);
      expect(got.at(-1)).toEqual(["step", by]);
      expect(got.findIndex((g) => (g as unknown[])[0] === "panel")).toBeLessThan(got.findIndex((g) => (g as unknown[])[0] === "step"));
    });

  it("lists Posebni znak grey until the toolbar offers it, then asks the toolbar for its dialog once the palette has closed", () => {
    vi.useFakeTimers();
    const editor = editorWith(true);
    expect(find(editor, "specialChar")!.disabled).toBe(true);
    const got: unknown[] = [];
    const on = (event: Event) => { got.push((event as CustomEvent<unknown>).detail); event.preventDefault(); };
    document.addEventListener("ductura:toolbar-palette-request", on);
    const stop = offerToolbarAction("characters");
    expect(find(editor, "specialChar")!.disabled).toBe(false);
    find(editor, "specialChar")!.run!();
    vi.runAllTimers();
    document.removeEventListener("ductura:toolbar-palette-request", on);
    stop();
    expect(got).toEqual(["characters"]);
  });

  it("lists Pravopis grey while no checker is active", () => {
    const editor = editorWith(true);
    expect(find(editor, "spellingToggle")!.disabled).toBe(true);
    expect(find(editor, "spellingNext")!.disabled).toBe(true);
  });

  it("lists Sadržaj na listu grey until the toolbar offers it, then asks it once the palette has closed", () => {
    vi.useFakeTimers();
    const editor = editorWith(true);
    expect(find(editor, "sheetToc")!.label).toBe("Sadržaj na listu");
    expect(find(editor, "sheetToc")!.disabled).toBe(true);
    const got: unknown[] = [];
    const on = (event: Event) => { got.push((event as CustomEvent<unknown>).detail); event.preventDefault(); };
    document.addEventListener("ductura:toolbar-palette-request", on);
    const stops = [offerToolbarAction("sheetToc")];
    expect(find(editor, "sheetToc")!.disabled).toBe(false);
    find(editor, "sheetToc")!.run!();
    vi.runAllTimers();
    document.removeEventListener("ductura:toolbar-palette-request", on);
    stops.forEach((stop) => stop());
    expect(got).toEqual(["sheetToc"]);
  });

  it("has no Diktiraj command, not even a grey one, until the toolbar offers dictation; then asks the toolbar", () => {
    vi.useFakeTimers();
    const editor = editorWith(true);
    expect(find(editor, "dictate")).toBeUndefined();
    expect(find(editor, "sample:dictate")).toBeUndefined();
    const got: unknown[] = [];
    const on = (event: Event) => { got.push((event as CustomEvent<unknown>).detail); event.preventDefault(); };
    document.addEventListener("ductura:toolbar-palette-request", on);
    const stop = offerToolbarAction("dictate");
    expect(find(editor, "dictate")).toMatchObject({ label: "Diktiraj", disabled: false, group: "Pisanje" });
    expect(find(editorWith(false), "dictate")).toBeUndefined();
    find(editor, "dictate")!.run!();
    vi.runAllTimers();
    document.removeEventListener("ductura:toolbar-palette-request", on);
    stop();
    expect(find(editor, "dictate")).toBeUndefined();
    expect(got).toEqual(["dictate"]);
  });

  it("lists the change steps grey until the toolbar offers them, then asks it", () => {
    vi.useFakeTimers();
    const editor = editorWith(true);
    expect(find(editor, "nextChange")!.disabled).toBe(true);
    expect(find(editor, "prevChange")!.disabled).toBe(true);
    const got: unknown[] = [];
    const on = (event: Event) => { got.push((event as CustomEvent<unknown>).detail); event.preventDefault(); };
    document.addEventListener("ductura:toolbar-palette-request", on);
    const stops = [offerToolbarAction("nextChange"), offerToolbarAction("prevChange")];
    find(editor, "nextChange")!.run!();
    find(editor, "prevChange")!.run!();
    vi.runAllTimers();
    document.removeEventListener("ductura:toolbar-palette-request", on);
    stops.forEach((stop) => stop());
    expect(got).toEqual(["nextChange", "prevChange"]);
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
