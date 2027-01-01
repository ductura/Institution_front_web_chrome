// @vitest-environment jsdom
// ED-OGL-3C: the sample's Umetanje and Oblikovanje entries run for real or are listed disabled with the reason.
import { Editor, type JSONContent } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV2, createEditorExtensionsV5 } from "@/editor";

import { useToolbarActionRequest } from "../../../../packages/app/src/host/editor/toolbar/palette-request";
import { editorCommandsHr as text } from "./messages.hr";
import { cleanFormatting, sampleDoorsC } from "./palette-sample-c";
import { paletteActions } from "./palette";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NODE = "cccccccc-cccc-4ccc-8ccc-ccccccccccc3";
const now = (fn?: () => void) => fn;
const edit = (fn: () => void) => () => { fn(); };
let root: Root | null = null;
const editors: Editor[] = [];
afterEach(() => {
  act(() => { root?.unmount(); });
  root = null;
  editors.splice(0).forEach((e) => e.destroy());
});

function sheet(v5: boolean, content: JSONContent[] = [{ type: "text", text: "Probni tekst." }]) {
  const editor = new Editor({ element: document.createElement("div"), editable: true,
    extensions: v5 ? createEditorExtensionsV5() : createEditorExtensionsV2(),
    content: { type: "doc", content: [{ type: "paragraph", attrs: { nodeId: NODE }, content }] } });
  editors.push(editor);
  return editor;
}

function answer(name: "formula" | "caseMenu", run: () => void) {
  const Probe = () => { useToolbarActionRequest(name, run, true); return null; };
  root = createRoot(document.createElement("div"));
  act(() => { root!.render(createElement(Probe)); });
}

describe("sample entries of Umetanje and Oblikovanje (ED-OGL-3C)", () => {
  it("toggles strike, sub and sup on the selection of a v5 sheet", () => {
    const editor = sheet(true);
    editor.commands.setTextSelection({ from: 1, to: 7 });
    for (const name of ["strike", "sub", "sup"] as const) {
      const door = sampleDoorsC(editor, now, edit)[name]!;
      expect(door.disabled, name).toBe(false);
      door.run!();
      expect(editor.state.doc.rangeHasMark(1, 7, editor.schema.marks[name]!), name).toBe(true);
    }
    // Contract v4 §3: sup never stands with sub, so Eksponent took Indeks off.
    expect(editor.state.doc.rangeHasMark(1, 7, editor.schema.marks.sub!)).toBe(false);
    sampleDoorsC(editor, now, edit).sup!.run!();
    expect(editor.state.doc.rangeHasMark(1, 7, editor.schema.marks.sup!)).toBe(false);
    expect(editor.state.doc.rangeHasMark(1, 7, editor.schema.marks.strike!)).toBe(true);
  });

  it("says why strike waits on a sheet without the mark, and waits for a selection", () => {
    const old = sheet(false);
    old.commands.setTextSelection({ from: 1, to: 7 });
    expect(sampleDoorsC(old, now, edit).strike).toMatchObject({ disabled: true, hint: text.sample.newSchema });
    const v5 = sheet(true);
    expect(sampleDoorsC(v5, now, edit).strike?.disabled).toBe(true);
    expect(sampleDoorsC(v5, now, edit).clean?.disabled).toBe(true);
    expect(sampleDoorsC(v5, now, edit).transform?.disabled).toBe(true);
  });

  it("takes the character formatting off and keeps link, paste and imported", () => {
    const editor = sheet(true, [{ type: "text", text: "Probni tekst.", marks: [
      { type: "bold" }, { type: "strike" }, { type: "textColor", attrs: { color: "blue" } }, { type: "highlight", attrs: { color: "#f0d48a" } },
      { type: "link", attrs: { href: "https://example.org" } }, { type: "paste", attrs: { pasteId: "p1" } }, { type: "imported" },
    ] }]);
    editor.commands.setTextSelection({ from: 1, to: 14 });
    expect(cleanFormatting(editor)).toBe(true);
    const marks = new Set<string>();
    editor.state.doc.nodesBetween(1, 14, (node) => { node.marks.forEach((m) => marks.add(m.type.name)); });
    expect([...marks].sort()).toEqual(["imported", "link", "paste"]);
    expect(cleanFormatting(editor)).toBe(false);
  });

  it("lists a toolbar entry disabled until the toolbar answers it, then runs it", () => {
    const editor = sheet(true);
    expect(sampleDoorsC(editor, now, edit).math).toMatchObject({ disabled: true, hint: text.notAvailable });
    expect(sampleDoorsC(editor, now, edit).chem).toMatchObject({ disabled: true, hint: text.sample.addon });
    expect(sampleDoorsC(editor, now, edit).tables).toMatchObject({ disabled: true, hint: text.notAvailable });
    const run = vi.fn();
    answer("formula", run);
    const math = sampleDoorsC(editor, now, edit).math!;
    expect(math.disabled).toBe(false);
    math.run!();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("opens the case menu for a selection from the palette's own entry", () => {
    const editor = sheet(true);
    editor.commands.setTextSelection({ from: 1, to: 7 });
    const run = vi.fn();
    answer("caseMenu", run);
    vi.useFakeTimers();
    try {
      const entry = paletteActions(editor, () => {}).find((a) => a.id === "sample:transform");
      expect(entry).toMatchObject({ label: "Velika i mala slova", disabled: false });
      entry!.run!();
      expect(run).not.toHaveBeenCalled();
      vi.runAllTimers();
      expect(run).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
    // The "VELIKA SLOVA" search still finds our own case commands.
    expect(paletteActions(editor, () => {}).some((a) => a.id === "caseUp")).toBe(true);
  });

  it("edits the link at the caret without a selection", () => {
    const editor = sheet(true, [{ type: "text", text: "Probni tekst.", marks: [{ type: "link", attrs: { href: "https://example.org" } }] }]);
    editor.commands.setTextSelection(3);
    expect(sampleDoorsC(editor, now, edit).link?.hint).not.toBe(text.selectedText);
  });
});
