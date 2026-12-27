// @vitest-environment jsdom
// ED-POB-84: what a source dropped on the sheet writes, where, and what is refused. jsdom sends no trusted event and lays
// nothing out, so the listeners of a drag are called by hand and the place under the pointer is given. Every source is invented.
import { Editor } from "@tiptap/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { insertCitationAt } from "@/components/editor/citations/citation-document";
import type { CanonicalDocumentV4 } from "@/domain/document/schema";
import { canonicalToTiptapV4, createEditorExtensionsV4 } from "@/editor";

import { storageKey } from "../left/left-model";
import { dragStash } from "../left/stash-restore";
import { dragSource, dropOf, placeUnder, SOURCE_DRAG_TYPE } from "./source-drag";

const ID = "00000000-0000-4000-8000-00000000c0a1";
const UNKNOWN = "00000000-0000-4000-8000-00000000c0a2";
const book = { id: ID, type: "book", title: "Ogledni vrt", year: 2026, place: "Ogledni grad", publisher: "Ogledni nakladnik",
  authors: [{ kind: "organization", name: "Ogledni institut" }] };
const nodeId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const text = (value: string) => ({ type: "text", text: value, marks: [] });
const WORK = { schemaVersion: 4, sources: [book], nodes: [
  { type: "paragraph", id: nodeId(1), children: [text("Vrt okuplja susjede.")] },
  { type: "codeBlock", id: nodeId(2), children: [text("ispis")] },
  { type: "formula", id: nodeId(3), tex: "x" },
  { type: "table", id: nodeId(4), header: false, stripes: false, landscape: false, rows: [["Vrt", "1"]] },
  { type: "paragraph", id: nodeId(5), children: [text("Dogovor"), { type: "footnote", text: "Bilješka." }, text(" traje.")] },
] } as unknown as CanonicalDocumentV4;

let editor: Editor;
beforeEach(() => {
  editor = new Editor({ element: document.body.appendChild(document.createElement("div")), extensions: createEditorExtensionsV4(),
    content: canonicalToTiptapV4(WORK) });
});
afterEach(() => { document.dispatchEvent(new Event("dragend")); vi.restoreAllMocks(); editor.destroy(); document.body.innerHTML = ""; });

/** The position of the first node of a kind. */
const find = (name: string) => {
  let at = -1;
  editor.state.doc.descendants((node, pos) => { if (at < 0 && node.type.name === name) at = pos; });
  return at;
};
/** Puts the pointer over a position: `inside` is the node the pointer is in, as the view answers. */
const pointer = (pos: number, inside: number) => {
  vi.spyOn(editor.view, "posAtCoords").mockReturnValue({ pos, inside });
  return { clientX: 10, clientY: 10, target: editor.view.dom.firstElementChild };
};
const citations = () => JSON.stringify(editor.getJSON()).split('"citation"').length - 1;

describe("the place under the pointer", () => {
  it("is the place in the text", () => {
    expect(placeUnder(editor.view, pointer(4, 0))).toBe(4);
  });
  it("is none outside the sheet, also on another copy of the text beside it", () => {
    const other = document.body.appendChild(document.createElement("p"));
    expect(placeUnder(editor.view, { ...pointer(4, 0), target: other })).toBeNull();
    expect(placeUnder(editor.view, { ...pointer(4, 0), target: null })).toBeNull();
  });
  it.each(["formula", "table", "footnote"])("is none on a %s", (name) => {
    expect(placeUnder(editor.view, pointer(find(name), find(name)))).toBeNull();
  });
});

describe("what a drop writes", () => {
  it("is what the button writes at the same place, wherever the caret stands", () => {
    editor.commands.setTextSelection(20);
    const drop = dropOf(editor, ID, pointer(4, 0))!;
    expect(drop.at).toBe(4);
    const button = insertCitationAt(editor.state, 4, ID, "", true)!;
    expect(drop.tr.steps.map((step) => step.toJSON())).toEqual(button.steps.map((step) => step.toJSON()));
    expect(drop.tr.steps).toHaveLength(1);
    expect(drop.tr.getMeta("uiEvent")).toBeUndefined();
  });
  it("is nothing for a source this work does not have", () => {
    expect(dropOf(editor, UNKNOWN, pointer(4, 0))).toBeNull();
    expect(dropOf(editor, "<b>tekst</b>", pointer(4, 0))).toBeNull();
  });
  it("is nothing in a block of code and between blocks", () => {
    expect(dropOf(editor, ID, pointer(find("codeBlock") + 2, find("codeBlock")))).toBeNull();
    expect(dropOf(editor, ID, pointer(find("codeBlock"), -1))).toBeNull();
    expect(insertCitationAt(editor.state, -1, ID)).toBeNull();
    expect(insertCitationAt(editor.state, 9_999, ID)).toBeNull();
  });
  it("is nothing while the work is read only", () => {
    editor.setEditable(false);
    expect(dropOf(editor, ID, pointer(4, 0))).toBeNull();
  });
  it("is a step of its own for undo", () => {
    editor.view.dispatch(editor.state.tr.insertText("Mali ", 1));
    editor.view.dispatch(dropOf(editor, ID, pointer(9, 0))!.tr);
    expect(citations()).toBe(1);
    editor.commands.undo();
    expect(citations()).toBe(0);
    expect(editor.getText()).toContain("Mali Vrt okuplja");
  });
});

describe("the drag", () => {
  type Handler = (event: unknown) => void;
  /** Starts a drag and answers with a way to send its next events; `data` is what the browser carries. */
  function start(sourceId = ID, isTrusted = true, begin = (event: DragEvent) => dragSource(editor, sourceId, event)) {
    const handlers = new Map<string, Handler>();
    const signals: AbortSignal[] = [];
    vi.spyOn(document, "addEventListener").mockImplementation((type: string, handler: unknown, options: unknown) => {
      // The editor listens on the document too, without a signal.
      const signal = (options as { signal?: AbortSignal } | undefined)?.signal;
      if (signal) { handlers.set(type, handler as Handler); signals.push(signal); }
    });
    vi.spyOn(editor.view, "coordsAtPos").mockReturnValue({ left: 5, right: 5, top: 1, bottom: 21 });
    const data = new Map<string, string>();
    const dataTransfer = { effectAllowed: "", dropEffect: "", get types() { return [...data.keys()]; },
      setData: (type: string, value: string) => data.set(type, value), getData: (type: string) => data.get(type) ?? "" };
    begin({ isTrusted, dataTransfer } as unknown as DragEvent);
    const send = (type: string, more: object) => {
      const event = { isTrusted: true, dataTransfer, preventDefault: vi.fn(), ...more };
      handlers.get(type)?.(event);
      return event;
    };
    return { data, dataTransfer, handlers, send, signals };
  }
  const line = () => document.querySelector<HTMLElement>("[data-source-drop]");

  describe("a stashed paragraph", () => {
    const key = storageKey("stash", "w");
    const item = { id: "piece", text: " i trg\nProlaz", at: "t" };
    const saved = JSON.stringify([item]);
    const begin = () => {
      localStorage.setItem(key, saved);
      const restored = vi.fn();
      const drag = start(ID, true, (event) => dragStash(editor, "w", item, event, restored));
      return { ...drag, restored };
    };
    afterEach(() => localStorage.removeItem(key));

    it("inserts at the pointer without deleting the selection and follows undo and redo", () => {
      editor.commands.setTextSelection({ from: 6, to: 11 });
      const { data, send, restored } = begin();
      expect([...data]).toEqual([["application/x-ductura-stash", item.id]]);
      send("drop", pointer(4, 0));
      expect(editor.state.doc.child(0).textContent).toBe("Vrt i trg");
      expect(editor.state.doc.child(1).textContent).toBe("Prolaz okuplja susjede.");
      expect(restored).toHaveBeenCalledOnce();
      expect(localStorage.getItem(key)).toBe("[]");
      editor.commands.undo();
      expect(editor.state.doc.child(0).textContent).toBe("Vrt okuplja susjede.");
      expect(localStorage.getItem(key)).toBe(saved);
      editor.commands.redo();
      expect(localStorage.getItem(key)).toBe("[]");
    });

    it.each(["removed", "readonly", "formula"])("leaves the document and stash alone when %s", (reason) => {
      const { send, restored } = begin();
      if (reason === "removed") localStorage.removeItem(key);
      if (reason === "readonly") editor.setEditable(false);
      const before = editor.state.doc;
      send("drop", reason === "formula" ? pointer(find("formula"), find("formula")) : pointer(4, 0));
      expect(editor.state.doc.eq(before)).toBe(true);
      expect(restored).not.toHaveBeenCalled();
      expect(localStorage.getItem(key)).toBe(reason === "removed" ? null : saved);
    });
  });

  it("carries the id under its own type only, shows the place, and cites there once", () => {
    const { data, dataTransfer, send, signals } = start();
    expect([...data]).toEqual([[SOURCE_DRAG_TYPE, ID]]);
    expect(line()!.hidden).toBe(true);
    const over = send("dragover", pointer(4, 0));
    expect(over.preventDefault).toHaveBeenCalled();
    expect(dataTransfer.dropEffect).toBe("copy");
    expect(line()!.hidden).toBe(false);
    expect(line()!.style.insetInlineStart).toBe("5px");
    expect(send("drop", pointer(4, 0)).preventDefault).toHaveBeenCalled();
    expect(citations()).toBe(1);
    expect(line()).toBeNull();
    expect(signals.every((signal) => signal.aborted)).toBe(true);
  });
  it("answers no, without a line, where nothing may be written", () => {
    const { dataTransfer, send } = start();
    const at = pointer(find("formula"), find("formula"));
    expect(send("dragover", at).preventDefault).toHaveBeenCalled();
    expect(dataTransfer.dropEffect).toBe("none");
    expect(line()!.hidden).toBe(true);
    send("drop", at);
    expect(citations()).toBe(0);
  });
  it("leaves an event outside the sheet to the page", () => {
    const { send } = start();
    const outside = { ...pointer(4, 0), target: document.body };
    expect(send("dragover", outside).preventDefault).not.toHaveBeenCalled();
    expect(send("drop", outside).preventDefault).not.toHaveBeenCalled();
    expect(citations()).toBe(0);
  });
  it("writes nothing for data that is not this drag's", () => {
    const { data, send } = start();
    data.set(SOURCE_DRAG_TYPE, UNKNOWN);
    send("drop", pointer(4, 0));
    expect(citations()).toBe(0);
  });
  it.each(["text/plain", "Files"])("leaves %s to the editor", (type) => {
    const { data, send } = start();
    data.clear();
    data.set(type, ID);
    expect(send("dragover", pointer(4, 0)).preventDefault).not.toHaveBeenCalled();
    expect(send("drop", pointer(4, 0)).preventDefault).not.toHaveBeenCalled();
    expect(citations()).toBe(0);
  });
  it("does not answer a script", () => {
    const { send } = start();
    send("drop", { ...pointer(4, 0), isTrusted: false });
    expect(citations()).toBe(0);
    vi.restoreAllMocks();
    expect(start(ID, false).handlers.size).toBe(0);
  });
  it("ends with the drag, and with any other that starts", () => {
    for (const type of ["dragend", "dragstart"]) {
      const { send, signals } = start();
      send(type, {});
      expect(signals.every((signal) => signal.aborted)).toBe(true);
      expect(line()).toBeNull();
      vi.restoreAllMocks();
    }
  });
});
