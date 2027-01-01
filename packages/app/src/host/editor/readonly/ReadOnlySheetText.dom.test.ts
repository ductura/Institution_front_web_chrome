// @vitest-environment jsdom
// Dio 0: the teacher's sheet is the student's editor, read only, with open comments marked over the same text,
// and a teacher's selection comes back as a comment place without reaching the page's own DOM reading.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { LiveTextDocument, TextRange } from "@/components/teacher/comment-place";

import { ReadOnlySheetText, verifiedAttachment } from "./ReadOnlySheetText";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const rects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} });
Range.prototype.getClientRects = rects as never;
Range.prototype.getBoundingClientRect = (() => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 })) as never;
Element.prototype.getClientRects = rects as never;

const NODE = "11111111-1111-4111-8111-111111111111" as TextRange["nodeId"];
const TEXT = "Na kraju, sintetični odlomak teksta rada.";
const DOCUMENT = {
  schemaVersion: 1,
  nodes: [{ type: "paragraph", id: NODE, children: [{ type: "text", text: TEXT, marks: [] }] }],
} as unknown as LiveTextDocument;
const COMMENT: TextRange = { nodeId: NODE, start: 10, end: 28 };

let root: Root | undefined;
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

function mount(marks: readonly TextRange[], onRange?: (range: TextRange) => void, outer?: () => void) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const render = (next: readonly TextRange[]) => act(() => {
    root?.render(h("div", { onMouseUp: outer }, h(ReadOnlySheetText, { document: DOCUMENT, marks: next, onRange })));
  });
  render(marks);
  return { host, render };
}

describe("ReadOnlySheetText", () => {
  it.each([4, 5] as const)("keeps the v%s paste mark without registering a second paste extension", (schemaVersion) => {
    const pasteId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    const work: LiveTextDocument = {
      schemaVersion, sources: [],
      nodes: [{ type: "paragraph", id: NODE, children: [{ type: "text", text: TEXT, marks: [{ type: "paste", pasteId }] }] }],
    };
    const warning = vi.spyOn(console, "warn");
    try {
      const host = document.createElement("div");
      document.body.append(host);
      root = createRoot(host);
      act(() => { root?.render(h(ReadOnlySheetText, { document: work, marks: [] })); });
      expect(host.querySelector(`[data-paste-id="${pasteId}"]`)?.textContent).toBe(TEXT);
      expect(warning).not.toHaveBeenCalledWith(expect.stringContaining("Duplicate extension names"));
    } finally {
      warning.mockRestore();
    }
  });

  it("numbers a table as while writing", () => {
    const work = { schemaVersion: 4, sources: [], nodes: [{ type: "table", id: NODE, rows: [["a", "b"]] }] } as unknown as LiveTextDocument;
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => { root?.render(h(ReadOnlySheetText, { document: work, marks: [] })); });
    expect(host.innerHTML).toContain("Tablica 1.");
  });

  it("draws the text in a read-only editor with the open comment marked", () => {
    const { host } = mount([COMMENT]);
    const editor = host.querySelector<HTMLElement>(".ProseMirror")!;
    expect(editor.getAttribute("contenteditable")).toBe("false");
    expect(editor.getAttribute("aria-readonly")).toBe("true");
    expect(editor.textContent).toBe(TEXT);
    expect(host.querySelector(`[data-node-id="${NODE}"]`)).not.toBeNull();
    expect(Array.from(host.querySelectorAll("mark"), (m) => m.textContent)).toEqual(["sintetični odlomak"]);
  });

  it("numbers the tables as the writing sheet does, also after a new copy of the text", async () => {
    const table = (id: string, title?: string) => ({ type: "table", id, rows: [["a"]], header: false, stripes: false, landscape: false, ...(title ? { title } : {}) });
    const work = (...titles: (string | undefined)[]) => ({
      schemaVersion: 4, sources: [], nodes: titles.map((title, i) => table(`${i + 1}1111111-1111-4111-8111-111111111111`, title)),
    }) as unknown as LiveTextDocument;
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const captions = () => Array.from(host.querySelectorAll("caption"), (c) => c.textContent);
    await act(async () => { root?.render(h(ReadOnlySheetText, { document: work("Ogled", undefined), marks: [] })); });
    expect(captions()).toEqual(["Tablica 1. Ogled", "Tablica 2. bez naslova"]);
    await act(async () => { root?.render(h(ReadOnlySheetText, { document: work(undefined, "Ogled"), marks: [] })); });
    expect(captions()).toEqual(["Tablica 1. bez naslova", "Tablica 2. Ogled"]);
  });

  it("lays the marks again when they change", () => {
    const { host, render } = mount([COMMENT]);
    render([]);
    expect(host.querySelectorAll("mark")).toHaveLength(0);
    render([{ nodeId: NODE, start: 0, end: 8 }]);
    expect(Array.from(host.querySelectorAll("mark"), (m) => m.textContent)).toEqual(["Na kraju"]);
  });

  it("reports a selection as a comment place and keeps it from the page", () => {
    const onRange = vi.fn();
    const outer = vi.fn();
    const { host } = mount([], onRange, outer);
    const paragraph = host.querySelector(`[data-node-id="${NODE}"]`)!;
    const text = paragraph.firstChild!;
    const range = document.createRange();
    range.setStart(text, 10);
    range.setEnd(text, 28);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    act(() => { paragraph.dispatchEvent(new MouseEvent("mouseup", { bubbles: true })); });
    expect(onRange).toHaveBeenCalledWith({ nodeId: NODE, start: 10, end: 28 });
    expect(outer).not.toHaveBeenCalled();
  });

  it("reports nothing for a collapsed selection, and lets the page read it where nobody comments", () => {
    const outer = vi.fn();
    const { host } = mount([], undefined, outer);
    window.getSelection()!.removeAllRanges();
    act(() => { host.querySelector(".ProseMirror")!.dispatchEvent(new MouseEvent("mouseup", { bubbles: true })); });
    expect(outer).toHaveBeenCalledTimes(1);
  });
});

describe("verifiedAttachment", () => {
  const bytes = new Uint8Array([1, 2, 3]);
  // sha256 of the bytes 01 02 03
  const SHA = "039058c6f2c0cb492c533b0a4d14ef77cc0f78abccced5287d84a1a2011cfb81";
  const ready = (sha256: string) => async () => ({ kind: "ready", bytes, mediaType: "image/png", sha256, pixelWidth: 1, pixelHeight: 1 }) as const;

  it("passes bytes whose hash is the one the route states", async () => {
    expect(await verifiedAttachment(ready(SHA))).toMatchObject({ kind: "ready", sha256: SHA });
  });

  it("never passes bytes that do not hash to the stated attachment", async () => {
    expect(await verifiedAttachment(ready("0".repeat(64)))).toEqual({ kind: "unavailable" });
  });

  it("leaves a failed read as it is", async () => {
    expect(await verifiedAttachment(async () => ({ kind: "notFound" }))).toEqual({ kind: "notFound" });
  });
});
