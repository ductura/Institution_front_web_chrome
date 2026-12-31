// @vitest-environment jsdom
// E08: the note beside a paragraph is device-local and never changes the document. All text is invented.
import { Editor } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PERSONAL_NOTES } from "../../../../../../src/client/device-forget";
import { storageKey } from "./left-model";
import { chapterParagraphs } from "./paragraph-notes";
import { paragraphNotesHr as t } from "./paragraph-notes.hr";
import { ParagraphNotes } from "./ParagraphNotes";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const node = (name: string, group: string, attrs: Record<string, unknown>) => ({ name, group, attrs });
const made = async () => {
  const { Node } = await import("@tiptap/core");
  const at = (names: Record<string, unknown>) => () => Object.fromEntries(Object.entries(names).map(([k, v]) => [k, { default: v }]));
  const spec = [node("heading", "block", { level: 2, id: null }), node("paragraph", "block", { id: null })];
  return [Node.create({ name: "doc", topNode: true, content: "block+" }), Node.create({ name: "text", group: "inline" }),
    ...spec.map((s) => Node.create({ name: s.name, group: s.group, content: "inline*", addAttributes: at(s.attrs), parseHTML: () => [], renderHTML: () => ["div", 0] }))];
};

describe("ParagraphNotes", () => {
  let root: Root;
  let host: HTMLElement;
  let editor: Editor;
  const text = (value: string) => [{ type: "text", text: value }];
  beforeEach(async () => {
    localStorage.clear();
    host = document.createElement("div"); document.body.append(host); root = createRoot(host);
    const { NODE_ID_ATTRIBUTE: id } = await import("../../../../../editor-core/src/editor/interop");
    const extensions = await made();
    for (const e of extensions) if (e.name === "heading" || e.name === "paragraph") e.config.addAttributes = () => ({ level: { default: 2 }, [id]: { default: null } });
    editor = new Editor({ extensions, content: { type: "doc", content: [
      { type: "heading", attrs: { level: 2, [id]: "h1" }, content: text("Uvod") },
      { type: "paragraph", attrs: { [id]: "p1" }, content: text("Prvi ogledni odlomak.") },
      { type: "paragraph", attrs: { [id]: "p2" }, content: text("Drugi ogledni odlomak.") },
      { type: "heading", attrs: { level: 2, [id]: "h2" }, content: text("Zaključak") },
      { type: "paragraph", attrs: { [id]: "p3" }, content: text("Kraj.") },
    ] } });
    editor.commands.setTextSelection(9);
  });
  afterEach(() => { act(() => root.unmount()); editor.destroy(); host.remove(); vi.restoreAllMocks(); });

  it("lists only the chapter's own paragraphs and marks the one at the caret", () => {
    const read = chapterParagraphs(editor.state.doc, "h1", editor.state.selection.from);
    expect(read.list.map((p) => p.block)).toEqual(["p1", "p2"]);
    expect(read.here).toBe("p1");
    expect(chapterParagraphs(editor.state.doc, "h2", editor.state.selection.from).here).toBeNull();
  });

  it("keeps a note readable after its paragraph is gone, and removes it only on the second press", async () => {
    const key = storageKey("block-note", "rad-1");
    localStorage.setItem(key, JSON.stringify({ p2: "Provjeriti izvor", p3: "Uz zaključak" }));
    act(() => root.render(createElement(ParagraphNotes, { editor, workId: "rad-1", chapterId: "h1", live: true })));
    expect(host.textContent).not.toContain(t.lost);
    const second = chapterParagraphs(editor.state.doc, "h1", 0).list[1]!;
    act(() => { editor.commands.deleteRange({ from: second.pos, to: second.pos + editor.state.doc.nodeAt(second.pos)!.nodeSize }); });
    // The panel reads the text after typing has paused.
    await act(() => new Promise((done) => setTimeout(done, 700)));
    expect(host.textContent).toContain(t.lost);
    expect(host.textContent).toContain("Provjeriti izvor");
    expect(host.textContent).not.toContain("Uz zaključak"); // still beside its paragraph, in the other chapter
    const button = () => [...host.querySelectorAll("button")].find((b) => b.textContent === t.remove || b.textContent === t.confirmRemove)!;
    act(() => button().click());
    expect(JSON.parse(localStorage.getItem(key)!)).toHaveProperty("p2");
    act(() => button().click());
    expect(JSON.parse(localStorage.getItem(key)!)).toEqual({ p3: "Uz zaključak" });
    expect(host.textContent).not.toContain(t.lost);
  });

  it("keeps the note on the device, out of the document, and sends nothing", () => {
    const sent = vi.spyOn(globalThis, "fetch");
    const before = JSON.stringify(editor.getJSON());
    act(() => root.render(createElement(ParagraphNotes, { editor, workId: "rad-1", chapterId: "h1", live: true })));
    const field = host.querySelector("textarea")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, "Provjeriti godinu");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const key = storageKey("block-note", "rad-1");
    expect(JSON.parse(localStorage.getItem(key)!)).toEqual({ p1: "Provjeriti godinu" });
    expect(PERSONAL_NOTES.some((prefix) => key.startsWith(prefix))).toBe(true);
    expect(JSON.stringify(editor.getJSON())).toBe(before);
    expect(sent).not.toHaveBeenCalled();
    expect(host.textContent).toContain(t.hint);
  });
});
