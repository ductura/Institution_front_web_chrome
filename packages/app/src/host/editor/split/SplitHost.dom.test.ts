// @vitest-environment jsdom
// ED-POB-71 (E3): the second view of the work is for reading. Whatever the person does in it (scrolling, choosing a part,
// selecting, copying, typing, pasting, dropping), the main editor sees no transaction, so the writing record gets no event.
import { Editor, type JSONContent } from "@tiptap/core";
import { AllSelection, TextSelection } from "@tiptap/pm/state";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { setSplitOpen, splitIsOpen } from "@/components/editor/split/split-open";
import { SplitHost } from "./SplitHost";
import { citationStyleOf } from "../citation-styles/catalog";
import { beforePlainCopy, citationLabelKey, citationLabelPlugin } from "../sources-mention/citation-labels";
import { openSplitView, type SplitView } from "./split-view";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const rects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} });
Range.prototype.getClientRects = rects as never;
Range.prototype.getBoundingClientRect = (() => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 })) as never;
Element.prototype.getClientRects = rects as never;
HTMLDialogElement.prototype.showModal = function () { this.open = true; };
HTMLDialogElement.prototype.close = function () { this.open = false; };

const text = (value: string) => [{ type: "text", text: value }];
const content: JSONContent = { type: "doc", content: [
  { type: "heading", attrs: { level: 1 }, content: text("Uvod") },
  { type: "paragraph", content: text("Vrt raste polako.") },
  { type: "table", attrs: { rows: [["Grad", "Broj"], ["Zadar", "2"]], header: true, stripes: false, landscape: false, title: "Gradovi" } },
  { type: "heading", attrs: { level: 1 }, content: text("Rasprava") },
  { type: "paragraph", content: [...text("Kasniji odlomak"), { type: "footnote", attrs: { text: "Bilješka uz odlomak" } }] },
  { type: "heading", attrs: { level: 1 } },
] };

let editor: Editor;
let root: Root;
let narrow: boolean;
/** Everything the writing record, the save and the pace hang on in LocalDocument: the main editor's own events. */
let events: string[];
const locks = vi.fn();
const fetched = vi.fn();
const stored = vi.spyOn(Storage.prototype, "setItem");

beforeEach(async () => {
  narrow = false;
  window.matchMedia = ((query: string) => ({ matches: narrow, media: query, addEventListener() {}, removeEventListener() {} })) as never;
  Object.defineProperty(navigator, "locks", { configurable: true, value: { request: locks } });
  vi.stubGlobal("fetch", fetched);
  editor = new Editor({ element: document.body.appendChild(document.createElement("div")), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(), content });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => { root.render(createElement(SplitHost, { editor, documentId: "rad" })); await tick(); });
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 8)));
  events = [];
  for (const name of ["transaction", "update", "selectionUpdate", "focus", "blur"] as const) editor.on(name, () => { events.push(name); });
  for (const spy of [locks, fetched, stored]) spy.mockClear();
});
afterEach(() => {
  act(() => { setSplitOpen(false); root.unmount(); });
  editor.destroy();
  document.body.replaceChildren();
});

const tick = (ms = 0) => new Promise((done) => setTimeout(done, ms));
/** One act draws, the next lets the timers of the drawn view run. */
const settle = () => act(async () => { await tick(5); });
const open = async () => { act(() => setSplitOpen(true)); await settle(); };
const pane = () => document.querySelector<HTMLElement>("[data-split-view]")!;
const sheet = () => pane().querySelector<HTMLElement>(".ProseMirror")!;
const scroller = () => pane().querySelector<HTMLElement>("[data-work-scroll]")!;
const select = () => pane().querySelector("select")!;
const plain = (value: string) => {
  const data = { types: ["text/plain", "text/html"], files: [], items: [], getData: (type: string) => (type === "text/plain" ? value : `<p>${value}</p>`), setData() {}, clearData() {} };
  return data as unknown as DataTransfer;
};
const fire = (event: Event, more: object = {}) => {
  for (const [key, value] of Object.entries(more)) Object.defineProperty(event, key, { value });
  (sheet().querySelector("p") ?? sheet()).dispatchEvent(event);
  return event;
};

describe("the second view of the work", () => {
  it("draws the same text, tables and footnotes, and is announced as read only", async () => {
    await open();
    expect(pane().getAttribute("aria-label")).toBe("Drugi dio rada");
    expect(sheet().getAttribute("contenteditable")).toBe("false");
    for (const [name, value] of [["role", "textbox"], ["aria-readonly", "true"], ["tabindex", "0"], ["aria-label", "Drugi dio rada, tekst samo za čitanje"]] as const) expect(sheet().getAttribute(name)).toBe(value);
    expect(sheet().textContent).toContain("Vrt raste polako.");
    expect(sheet().querySelector("table caption")!.textContent).toBe("Tablica 1. Gradovi");
    expect(sheet().querySelector("[data-footnote]")!.getAttribute("aria-label")).toMatch(/^Fusnota .*: Bilješka uz odlomak$/);
    expect(sheet().querySelectorAll('button, input, textarea, [contenteditable="true"]')).toHaveLength(0);
    expect(pane().textContent).toContain("Samo za čitanje. Pišete i poveznice otvarate u glavnom tekstu.");
  });

  it("makes no event of the record by scrolling, choosing a part, selecting or trying to write", async () => {
    await open();
    const main = editor.state;
    const shown = sheet().innerHTML;
    await act(async () => {
      scroller().scrollTop = 400;
      scroller().dispatchEvent(new Event("scroll"));
      select().value = "1";
      select().dispatchEvent(new Event("change", { bubbles: true }));

      sheet().focus();
      const words = Array.from(sheet().querySelectorAll("p"), (p) => p.firstChild!);
      getSelection()!.setBaseAndExtent(words[0]!, 0, words.at(-1)!, 4);
      document.dispatchEvent(new Event("selectionchange"));
      fire(new KeyboardEvent("keydown", { key: "a", ctrlKey: true, bubbles: true, cancelable: true }));

      for (const key of ["a", "Enter", "Backspace", "Delete", "Tab"]) {
        fire(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
        fire(new KeyboardEvent("keypress", { key, charCode: 97, bubbles: true, cancelable: true }));
        fire(new KeyboardEvent("keyup", { key, bubbles: true }));
      }
      for (const key of ["b", "z", "y", "v", "x"]) fire(new KeyboardEvent("keydown", { key, ctrlKey: true, bubbles: true, cancelable: true }));
      for (const inputType of ["insertText", "deleteContentBackward", "insertParagraph"]) fire(new InputEvent("beforeinput", { inputType, data: "x", bubbles: true, cancelable: true }));
      fire(new CompositionEvent("compositionstart", { bubbles: true }));
      fire(new CompositionEvent("compositionend", { data: "x", bubbles: true }));
      for (const name of ["paste", "cut", "copy"]) fire(new Event(name, { bubbles: true, cancelable: true }), { clipboardData: plain("tuđi tekst") });
      for (const name of ["dragover", "drop"]) fire(new MouseEvent(name, { bubbles: true, cancelable: true }), { dataTransfer: plain("tuđi tekst") });
      await tick(700);
    });
    expect(events).toEqual([]);
    expect(editor.state).toBe(main);
    expect(sheet().innerHTML).toBe(shown);
    for (const spy of [locks, fetched, stored]) expect(spy).not.toHaveBeenCalled();
  });

  it("keeps the browser's own undo away from the main text while the person is in the view", async () => {
    await open();
    const undo = () => { const event = new InputEvent("beforeinput", { inputType: "historyUndo", bubbles: true, cancelable: true }); editor.view.dom.dispatchEvent(event); return event.defaultPrevented; };
    const reached = vi.fn();
    editor.view.dom.addEventListener("beforeinput", reached);
    for (const element of [sheet(), select()]) {
      element.focus();
      const key = new KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true, cancelable: true });
      element.dispatchEvent(key);
      expect(key.defaultPrevented).toBe(true);
      expect(undo()).toBe(true);
    }
    expect(reached).not.toHaveBeenCalled();
    // Outside the view the main text keeps its own undo.
    (document.activeElement as HTMLElement).blur();
    undo();
    expect(reached).toHaveBeenCalledOnce();
  });

  it("keeps it away in the whole drawer and on the places of the column that take no focus", async () => {
    const reached = vi.fn();
    editor.view.dom.addEventListener("beforeinput", reached);
    const undone = () => {
      reached.mockClear();
      const target = document.activeElement ?? document.body;
      const key = new KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true, cancelable: true });
      const menu = new InputEvent("beforeinput", { inputType: "historyUndo", bubbles: true, cancelable: true });
      target.dispatchEvent(key);
      editor.view.dom.dispatchEvent(menu);
      return [!key.defaultPrevented, reached.mock.calls.length > 0];
    };
    await open();
    pane().focus();
    expect(document.activeElement).toBe(pane());
    expect(undone()).toEqual([false, false]);
    act(() => setSplitOpen(false));
    await settle();
    narrow = true;
    await open();
    const drawer = pane().closest("dialog")!;
    const cross = drawer.querySelector("button")!;
    expect(pane().contains(cross)).toBe(false);
    cross.focus();
    expect(undone()).toEqual([false, false]);
    cross.blur();
    expect(document.activeElement).toBe(document.body);
    expect(undone()).toEqual([false, false]);
    act(() => setSplitOpen(false));
    await settle();
    (document.activeElement as HTMLElement).blur();
    expect(undone()).toEqual([true, true]);
  });

  it("lets no text be dragged out of it into the main text", async () => {
    await open();
    expect(fire(new MouseEvent("dragstart", { bubbles: true, cancelable: true }), { dataTransfer: plain("x") }).defaultPrevented).toBe(true);
    expect(events).toEqual([]);
  });

  it("draws a link as text that leads nowhere, so a click cannot leave the page of writing", async () => {
    editor.commands.insertContentAt(editor.state.doc.content.size, { type: "paragraph", content: [{ type: "text", text: "izvor", marks: [{ type: "link", attrs: { href: "https://example.org/a" } }] }] });
    await open();
    const link = sheet().querySelector("a")!;
    expect([link.textContent, link.hasAttribute("href")]).toEqual(["izvor", false]);
  });

  it("follows the main text and its headings, and leaves the main selection where it is", async () => {
    await open();
    expect(Array.from(select().options, (o) => o.textContent)).toEqual(["Početak rada", "1 Uvod", "2 Rasprava", "3 Bez naslova"]);
    await act(async () => {
      editor.commands.insertContentAt(8, "Ujutro ");
      editor.commands.insertContentAt(2, "vodni ");
      await tick(1200);
    });
    const written = events.length;
    // The same listeners do see the person write in the main text.
    expect(events.filter((name) => name === "update")).toHaveLength(2);
    const { selection } = editor.state;
    expect(sheet().textContent).toContain("Ujutro");
    expect(select().options[1]!.textContent).toBe(`1 ${editor.state.doc.firstChild!.textContent}`);
    expect(select().options[1]!.textContent).toContain("vodni");
    await act(async () => { await tick(50); });
    expect(events).toHaveLength(written);
    expect(editor.state.selection).toBe(selection);
  });

  it("starts at the choice of the part, and Esc or the button closes it and gives the focus back", async () => {
    const button = document.body.appendChild(document.createElement("button"));
    for (const way of ["Escape", "button"]) {
      button.focus();
      await open();
      expect(document.activeElement).toBe(select());
      await act(async () => {
        if (way === "Escape") sheet().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
        else pane().querySelector<HTMLButtonElement>('button[aria-label="Zatvori drugi dio rada"]')!.click();
      });
      await settle();
      expect(splitIsOpen()).toBe(false);
      expect(pane()).toBeNull();
      expect(document.activeElement).toBe(button);
    }
    expect(events).toEqual([]);
  });

  it("is a drawer over the text on a narrow window, never a second column", async () => {
    narrow = true;
    await open();
    expect(document.querySelector("section[data-split-view]")).toBeNull();
    const drawer = pane().closest("dialog")!;
    expect(drawer.textContent).toContain("Vrt raste polako.");
    await act(async () => { drawer.querySelector<HTMLButtonElement>('button[aria-label="Zatvori drugi dio rada"]')!.click(); });
    expect(splitIsOpen()).toBe(false);
    expect(events).toEqual([]);
  });

  it("closes with the work it belongs to", async () => {
    await open();
    await act(async () => { root.render(createElement(SplitHost, { editor, documentId: "drugi" })); });
    expect(splitIsOpen()).toBe(false);
  });
});

describe("a copy from the second view (ED-POB-37)", () => {
  const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const cited = { type: "citation", attrs: { sourceId: A, locator: "12" } };
  const note = { type: "footnote", attrs: { text: "Usp.", content: [{ type: "text", text: "Usp. ", marks: ["bold"] }, { type: "citation", sourceId: A }] } };
  const table = content.content![2]!;
  const alfa = { id: A, type: "book", authors: [{ kind: "organization", name: "Alfa" }], year: 2020, title: "Ogledni naslov", place: "Ogledni grad", publisher: "Ogledni nakladnik" };
  const setSources = (sources: unknown[]) => editor.view.dispatch(editor.state.tr.setDocAttribute("sources", sources));
  const opened = () => openSplitView(document.body.appendChild(document.createElement("div")), editor, async () => null as never, () => {});
  const same = (split: SplitView, from = 0, to = editor.state.doc.content.size) => {
    const copies = [editor.view, split.view].map((view) => {
      const { doc, tr } = view.state;
      view.dispatch(tr.setSelection(from === 0 ? new AllSelection(doc) : TextSelection.create(doc, from, to)));
      const { dom, text: words } = view.serializeForClipboard(view.state.selection.content());
      return { html: dom.innerHTML, words };
    });
    expect(copies[1]).toEqual(copies[0]);
    return copies[1]!.html;
  };

  it("carries a readable citation and the words of a formatted note into a plain note field", () => {
    editor.commands.setContent({ type: "doc", content: [
      { type: "paragraph", content: [...text("Vrt "), cited, ...text(" raste"), note, ...text(" Kraj")] },
    ] });
    setSources([alfa]);
    editor.registerPlugin(citationLabelPlugin(() => citationStyleOf("ieee")!, () => false, () => null, editor.schema), beforePlainCopy);
    const split = opened();
    for (const view of [editor.view, split.view]) {
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 5, 13)));
      const { text: words } = view.serializeForClipboard(view.state.selection.content());
      expect(words).toBe("(Alfa, 2020, str. 12) raste[Usp. (Alfa, 2020)]");
    }
    split.destroy();
  });

  it("is the copy of the main text, for each style, also before the labels are drawn and after a change of the text", async () => {
    editor.commands.setContent({ type: "doc", content: [
      { type: "paragraph", content: [...text("Vrt "), cited, ...text(" raste"), note] }, { type: "paragraph" }, table, { type: "paragraph", content: text("Kraj") },
    ] });
    setSources([alfa]);
    const split = opened();
    expect(same(split)).not.toContain("Alfa");
    for (const id of ["apa", "ieee"]) {
      editor.registerPlugin(citationLabelPlugin(() => citationStyleOf(id)!, () => false, () => null, editor.schema), beforePlainCopy);
      expect(same(split)).toMatch(/\(Alfa, 2020[^<]*12\)<\/span>/u);
      expect(same(split, 2, 13)).toContain("data-content-cited");
      if (id === "apa") editor.unregisterPlugin(citationLabelKey);
    }
    editor.commands.insertContentAt(1, "Novi ");
    await tick(1500);
    expect(same(split)).toContain("Novi Vrt");
    split.destroy();
  });

  it.each(["corrected", "added"] as const)("names a source %s while the view is open as the main text does", async (change) => {
    editor.commands.setContent({ type: "doc", content: [{ type: "paragraph", content: [...text("Vrt "), cited, ...text(" raste"), note] }] });
    setSources([alfa]);
    editor.registerPlugin(citationLabelPlugin(() => citationStyleOf("apa")!, () => false, () => null, editor.schema), beforePlainCopy);
    const split = opened();
    expect(same(split)).toContain("(Alfa, 2020");
    if (change === "corrected") setSources([{ ...alfa, year: 2021 }]);
    else {
      const id = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
      setSources([alfa, { ...alfa, id, authors: [{ kind: "organization", name: "Beta" }], year: 1973 }]);
      editor.commands.insertContentAt(1, [{ type: "citation", attrs: { sourceId: id } },
        { type: "footnote", attrs: { text: "V.", content: [{ type: "text", text: "V. " }, { type: "citation", sourceId: id }] } }]);
    }
    await tick(1500);
    const copied = same(split);
    if (change === "corrected") {
      expect(copied).toContain("(Alfa, 2021");
      // A generated paragraph UUID can contain 2020. Keep checking both the label and footnote metadata.
      const citationHtml = copied.replace(/ data-node-id="[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}"/gu, "");
      expect(citationHtml).not.toContain("2020");
    } else expect(copied.match(/\(Beta, 1973\)/gu)).toHaveLength(2);
    split.destroy();
  });
});
