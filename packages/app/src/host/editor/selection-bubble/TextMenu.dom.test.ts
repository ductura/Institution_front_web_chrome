// @vitest-environment jsdom
// ED-91: the right-click menu in the text runs the same actions as the bubble. Every text here is invented.
import { Editor } from "@tiptap/core";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { createEditorExtensionsV3, createEditorExtensionsV4 } from "@/editor";

import { textMenuEntries } from "../toolbar/context-menu-model";
import { requestedAction, requestSelectionAction } from "./selection-action-event";
import { objectAtMenu, opensObject, removeObject } from "./object-at-menu";
import { TextMenu } from "./TextMenu";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom measures nothing; ProseMirror asks text ranges where they stand when it scrolls to the selection.
const rect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) }) as DOMRect;
for (const proto of [Range.prototype, Element.prototype] as { getClientRects: unknown; getBoundingClientRect: unknown }[]) {
  proto.getClientRects ??= () => [rect()] as unknown as DOMRectList;
  proto.getBoundingClientRect ??= rect;
}

const WORK = "00000000-0000-4000-8000-0000000000e8";
let editor: Editor | null = null;
let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount()); root = null; editor?.destroy(); editor = null;
  document.body.innerHTML = ""; localStorage.clear();
});

async function mount(editable = true, version: 3 | 4 = 3) {
  const place = document.createElement("div");
  document.body.append(place);
  editor = new Editor({ element: place, editable, extensions: version === 4 ? createEditorExtensionsV4() : createEditorExtensionsV3(), content: { type: "doc", content: [{
    type: "paragraph", attrs: { nodeId: "00000000-0000-4000-8000-000000000001" },
    content: [{ type: "text", text: "Sintetična rečenica o vrtu." }] }] } });
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(createElement(TextMenu, { editor: editor!, workId: WORK, version })); });
}

/** A keyboard right click (no pointer position) over the current selection. */
async function rightClick(init: MouseEventInit = {}) {
  const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 0, clientY: 0, ...init });
  await act(async () => { editor!.view.dom.dispatchEvent(event); });
  return event;
}
const select = (from: number, to: number) =>
  editor!.view.dispatch(editor!.state.tr.setSelection(TextSelection.create(editor!.state.doc, from, to)));
const menu = () => document.querySelector<HTMLElement>('[role="menu"][aria-label="Izbornik teksta"]');
const item = (name: string) => [...(menu()?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]
  .find((b) => b.querySelector("span")?.textContent === name);

describe("TextMenu", () => {
  it("offers the selected-text items and moves the selection into a quote", async () => {
    await mount();
    select(12, 20);
    const event = await rightClick();
    expect(event.defaultPrevented).toBe(true);
    expect(item("U fusnotu")?.getAttribute("aria-disabled")).toBeNull();
    await act(async () => { item("U blok-citat")!.click(); });
    expect(menu()).toBeNull();
    const quotes: string[] = [];
    editor!.state.doc.descendants((n) => { if (n.type.name === "quote") quotes.push(n.textContent); });
    expect(quotes).toEqual(["rečenica"]);
  });

  it("moves the selection into a footnote from the right-click menu, now that the bubble no longer offers it (ED-OGL-3)", async () => {
    await mount();
    select(12, 20);
    await rightClick();
    await act(async () => { item("U fusnotu")!.click(); });
    const notes: string[] = [];
    editor!.state.doc.descendants((n) => { if (n.type.name === "footnote") notes.push(n.attrs.text as string); });
    expect(notes).toEqual(["rečenica"]);
  });

  it("offers at the caret what the heading or the quote there takes, and runs it (NAR-5)", async () => {
    await mount();
    act(() => { editor!.chain().setTextSelection(3).setNode("heading", { level: 2 }).run(); });
    await rightClick();
    expect(item("Poglavlje")).toBeUndefined();
    await act(async () => { item("Podnaslov")!.click(); });
    expect(editor!.state.doc.firstChild!.attrs.level).toBe(3);
    act(() => { editor!.chain().setNode("quote").run(); });
    await rightClick();
    await act(async () => { item("Vrati u odlomak")!.click(); });
    expect(editor!.state.doc.firstChild!.type.name).toBe("paragraph");
    await rightClick();
    expect(item("Vrati u odlomak")).toBeUndefined();
  });

  it("puts a mark to come back to at the caret", async () => {
    await mount();
    select(12, 12);
    await rightClick();
    expect(item("Grafikon iz tablice: stupci")).toBeUndefined();
    await act(async () => { item("Za provjeru")!.click(); });
    expect(editor!.state.doc.textContent).toBe("Sintetična [?] rečenica o vrtu.");
  });

  it("opens at the caret for Shift+F10, which reports the shift key but no pointer position (ED-CIJELI)", async () => {
    await mount();
    select(12, 12);
    const event = await rightClick({ shiftKey: true });
    expect(event.defaultPrevented).toBe(true);
    expect(item("Za provjeru")).toBeDefined();
  });

  it("asks the mentor about the selection with a first line, and sends nothing (ED-POB-12)", async () => {
    await mount();
    select(12, 20);
    await rightClick();
    let asked: unknown = null;
    const onAsk = (e: Event) => { asked = (e as CustomEvent).detail; };
    document.addEventListener("ductura:comment-new", onAsk);
    await act(async () => { item("Pitaj mentora")!.click(); });
    document.removeEventListener("ductura:comment-new", onAsk);
    expect(asked).toBe("Pitanje mentoru: ");
    expect(editor!.state.selection.from).toBe(12);
    expect(editor!.state.selection.to).toBe(20);
  });

  it("opens with the menu key for the selected object, not only with Shift+F10 (NAR-5)", async () => {
    await mount(true, 4);
    const at = editor!.state.doc.content.size;
    await act(async () => {
      editor!.view.dispatch(editor!.state.tr.insert(at, editor!.schema.nodes.image!.create({ attachmentId: WORK, widthPercent: 100, align: "center", landscape: false, alt: "Sintetična slika." })));
      editor!.commands.setNodeSelection(at);
    });
    await act(async () => { editor!.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "ContextMenu", bubbles: true })); });
    // A browser may report the middle of the focused element for the menu key.
    const event = await rightClick({ clientX: 40, clientY: 40 });
    expect(event.defaultPrevented).toBe(true);
    expect(item("Položaj slike")).toBeDefined();
  });

  it("runs an action asked for by Uredi or the palette on the selection (ED-CIJELI)", async () => {
    await mount();
    select(12, 20);
    let taken = false;
    await act(async () => { taken = requestSelectionAction("toQuote"); });
    expect(taken).toBe(true);
    const quotes: string[] = [];
    editor!.state.doc.descendants((n) => { if (n.type.name === "quote") quotes.push(n.textContent); });
    expect(quotes).toEqual(["rečenica"]);
    expect(requestedAction(new CustomEvent("x", { detail: "copy" }))).toBeNull();
  });

  it("changes the case of the selection and reports a paragraph at the document edge (ED-OGL-3)", async () => {
    await mount();
    select(1, 11);
    await act(async () => { requestSelectionAction("caseUp"); });
    expect(editor!.state.doc.textContent).toBe("SINTETIČNA rečenica o vrtu.");
    select(1, 11);
    await act(async () => { requestSelectionAction("caseLow"); });
    expect(editor!.state.doc.textContent).toBe("sintetična rečenica o vrtu.");
    const before = editor!.state.doc.toJSON();
    await act(async () => { requestSelectionAction("moveParagraphUp"); });
    expect(editor!.state.doc.toJSON()).toEqual(before);
  });

  it("offers both chart types when opening the menu with a V4 table selected", async () => {
    await mount(true, 4);
    const at = editor!.state.doc.content.size;
    await act(async () => {
      const { state, view } = editor!;
      const table = state.schema.nodes.table!.create({
        rows: [["Naziv", "Broj"], ["A", "1"]], header: true, stripes: false, landscape: false,
      });
      const tr = state.tr.insert(at, table);
      view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, at)));
    });
    expect((await rightClick()).defaultPrevented).toBe(true);
    expect(item("Grafikon iz tablice: stupci")).toBeDefined();
    expect(item("Grafikon iz tablice: linija")).toBeDefined();
  });

  const names = () => [...menu()!.querySelectorAll('[role="menuitem"] span:first-child')].map((s) => s.textContent);
  /** Appends a node to a V4 document and returns where it stands. */
  const append = async (type: string, attrs: Record<string, unknown>) => {
    await mount(true, 4);
    const at = editor!.state.doc.content.size;
    await act(async () => { editor!.view.dispatch(editor!.state.tr.insert(at, editor!.schema.nodes[type]!.create(attrs))); });
    return at;
  };
  const tableRows = (at: number) => editor!.state.doc.nodeAt(at)!.attrs;

  it("in a table cell adds a row below it and turns the header off (NAR-5)", async () => {
    const at = await append("table", { rows: [["Naziv", "Broj"], ["A", "1"]], header: true, stripes: false, landscape: false });
    const cell = () => editor!.view.dom.querySelector<HTMLElement>('[data-row="1"][data-col="0"]')!;
    const openInCell = () => act(async () => {
      cell().dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 5, clientY: 5 }));
    });
    await openInCell();
    expect(names()).toEqual(expect.arrayContaining(["Umetni redak ispod", "Umetni stupac desno", "Ukloni redak", "Ukloni stupac", "Naslov i izvor"]));
    await act(async () => { item("Umetni redak ispod")!.click(); });
    const { blockAtomFromAttrs } = await import("../../../../../editor-core/src/editor/interop-v4");
    expect((blockAtomFromAttrs("table", tableRows(at)).rows as string[][]).length).toBe(3);
    await openInCell();
    await act(async () => { item("Zaglavlje: isključi")!.click(); });
    expect(blockAtomFromAttrs("table", tableRows(at)).header).toBeFalsy();
  });

  it("on a picture offers its caption, placement and replacement (NAR-5)", async () => {
    const at = await append("image", { attachmentId: WORK, widthPercent: 100, align: "center", landscape: false, alt: "Sintetična slika." });
    await act(async () => { editor!.commands.setNodeSelection(at); });
    await rightClick();
    expect(names()).toEqual(["Naslov i izvor", "Položaj slike", "Zamijeni sliku", "Ukloni"]);
    let asked: unknown = null;
    editor!.view.dom.addEventListener("ductura-image-action", (e) => { asked = (e as CustomEvent).detail; });
    await act(async () => { item("Položaj slike")!.click(); });
    expect(asked).toBe("placement");
  });

  it("on a citation opens the window with its source and page (NAR-5)", async () => {
    const at = await append("paragraph", { nodeId: "00000000-0000-4000-8000-000000000002" });
    await act(async () => {
      editor!.view.dispatch(editor!.state.tr.insert(at + 1, editor!.schema.nodes.citation!.create({ sourceId: WORK })));
      editor!.commands.setNodeSelection(at + 1);
    });
    await rightClick();
    expect(names()).toEqual(["Stranica i potvrda", "Ukloni"]);
  });

  /** Puts a footnote after the first word and selects it. */
  const withNote = async () => {
    await mount();
    await act(async () => {
      const { state, view } = editor!;
      const tr = state.tr.insert(11, state.schema.nodes.footnote!.create({ text: "Sintetična bilješka." }));
      view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, 11)));
    });
  };

  it("refuses a stale footnote after the document shrinks, including an already prepared open action", async () => {
    await withNote();
    const e = editor!;
    const object = objectAtMenu(e, null, true)!;
    const open = opensObject(e, object)!;
    await rightClick();
    act(() => { e.commands.clearContent(); });
    const before = e.state;
    expect(before.doc.content.size).toBeLessThan(object.pos);
    expect(removeObject(e, object)).toBe(false);
    expect(opensObject(e, object)).toBeNull();
    expect(open).not.toThrow();
    await act(async () => { item("Ukloni")!.click(); });
    expect(menu()).toBeNull();
    expect(e.state.doc).toBe(before.doc);
    expect(e.state.selection.eq(before.selection)).toBe(true);
  });

  it.each(["replacement", "selection"])("does not apply the old picture menu after a %s change", async (change) => {
    const attrs = { attachmentId: WORK, widthPercent: 100, align: "center", landscape: false, alt: "Prva slika." };
    const at = await append("image", attrs);
    const e = editor!;
    act(() => { e.commands.setNodeSelection(at); });
    await rightClick();
    act(() => {
      if (change === "replacement") {
        const node = e.schema.nodes.image!.create({ ...attrs, alt: "Druga slika." });
        const tr = e.state.tr.replaceWith(at, at + 1, node);
        e.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, at)));
      } else {
        e.commands.setTextSelection(3);
      }
    });
    let requests = 0;
    e.view.dom.addEventListener("ductura-image-action", () => { requests++; });
    const before = e.state;
    await act(async () => { item("Zamijeni sliku")!.click(); });
    expect(requests).toBe(0);
    expect(menu()).toBeNull();
    expect(e.state.doc).toBe(before.doc);
    expect(e.state.selection.eq(before.selection)).toBe(true);
  });

  it("on a footnote offers what can be done with it, never the items for selected text (NAR-5)", async () => {
    await withNote();
    await rightClick();
    expect([...menu()!.querySelectorAll('[role="menuitem"]')].map((i) => i.textContent)).toEqual(["Otvori", "Ukloni"]);
    expect(menu()!.textContent).toContain("Fusnota");
    let opened = 0;
    editor!.view.dom.querySelector("[data-footnote]")!.addEventListener("click", () => { opened += 1; });
    await act(async () => { item("Otvori")!.click(); });
    expect(opened).toBe(1);
  });

  it("the pointer on a footnote selects it; Ukloni takes only it out, and undo gives it back", async () => {
    await withNote();
    select(3, 3);
    const mark = editor!.view.dom.querySelector("[data-footnote]")!;
    await act(async () => { mark.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 30, clientY: 40 })); });
    expect(editor!.state.selection).toBeInstanceOf(NodeSelection);
    await act(async () => { item("Ukloni")!.click(); });
    expect(editor!.view.dom.querySelector("[data-footnote]")).toBeNull();
    expect(editor!.state.doc.textContent).toBe("Sintetična rečenica o vrtu.");
    await act(async () => { editor!.commands.undo(); });
    expect(editor!.view.dom.querySelector("[data-footnote]")).not.toBeNull();
  });

  it("keeps the browser's menu on Shift and in a work that cannot be written in", async () => {
    await mount();
    expect((await rightClick({ shiftKey: true, clientX: 30, clientY: 40 })).defaultPrevented).toBe(false);
    expect(menu()).toBeNull();
    act(() => root?.unmount()); root = null; editor?.destroy();
    await mount(false);
    expect((await rightClick()).defaultPrevented).toBe(false);
    expect(menu()).toBeNull();
  });
});

describe("textMenuEntries flags", () => {
  const base = { role: "student" as const, editable: true, hasSelection: true, canComment: true };
  const disabled = (e: ReturnType<typeof textMenuEntries>, id: string) => e?.find((x) => x.kind === "item" && x.id === id);
  it("greys out what cannot be done there", () => {
    const e = textMenuEntries({ ...base, footnote: false, inQuote: true });
    expect(disabled(e, "toFootnote")).toMatchObject({ disabled: true });
    expect(disabled(e, "toQuote")).toMatchObject({ disabled: true });
    expect(disabled(textMenuEntries(base), "toFootnote")).toMatchObject({ disabled: false });
  });
});
