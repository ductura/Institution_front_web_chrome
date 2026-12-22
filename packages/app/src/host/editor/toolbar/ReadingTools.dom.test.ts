// @vitest-environment jsdom
// ED-OGL-15: the reading view keeps the tool row, as the sample's read row does (workspace.js:98): the versions of the work,
// the text size, reading aloud, Više and the focus button. No writing tool is drawn, and nothing in the row changes the text.
import { Editor } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";
import { WORK_HISTORY_EVENT } from "../../../../../../src/components/editor/commands/work-history-event.ts";
import { FOCUS_MODE_EVENT } from "@/components/editor/layout-prefs/focus-mode";
import { READING_OMIT, ReadingTools } from "./ReadingTools";
import { toolbarGroups, type ToolbarCommands } from "./toolbar-model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// jsdom has no modal dialog; the read-aloud window only needs to open.
const dialogProto = HTMLDialogElement.prototype as { showModal?: () => void; close?: () => void };
dialogProto.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
dialogProto.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

function draw(props: Partial<Parameters<typeof ReadingTools>[0]> = {}) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const onZoom = vi.fn();
  const onZoomTo = vi.fn();
  act(() => root!.render(createElement(ReadingTools, { editor: null, zoom: 1, onZoom, onZoomTo, ...props })));
  return { host, onZoom, onZoomTo };
}

const all = (): ToolbarCommands => ({
  undo: vi.fn(), redo: vi.fn(), setBlock: vi.fn(), toggleBold: vi.fn(), toggleItalic: vi.fn(), toggleBulletList: vi.fn(), toggleNumberedList: vi.fn(),
  toggleQuote: vi.fn(), toggleUnderline: vi.fn(), toggleStrike: vi.fn(), toggleSub: vi.fn(), toggleSup: vi.fn(), clearFormatting: vi.fn(), openStyle: vi.fn(),
});

describe("the reading view's tool row (ED-OGL-15)", () => {
  it("draws the sample's read row: versions, text size, reading aloud, then the focus button", () => {
    const { host } = draw();
    const tools = [...host.querySelectorAll<HTMLElement>("[data-tool]")].map((el) => el.getAttribute("data-tool"));
    expect(tools).toEqual(["history", "zoom-out", "zoom-reset", "zoom-in", "read", "focus"]);
    expect(host.querySelector('[data-tool="history"]')?.textContent).toBe("Pregled rada");
    expect(host.querySelector('[data-tool="zoom-reset"]')?.textContent).toBe("100 %");
    expect(host.querySelector('[data-tool="zoom-out"]')?.getAttribute("aria-label")).toBe("Smanji tekst");
    expect(host.querySelector('[data-tool="zoom-in"]')?.getAttribute("aria-label")).toBe("Povećaj tekst");
    expect(host.querySelector('[data-tool="read"]')?.getAttribute("aria-label")).toBe("Čitaj naglas");
    expect(host.querySelector('[data-tool="focus"]')?.getAttribute("aria-label")).toBe("Fokus");
    expect(host.querySelectorAll("button:disabled")).toHaveLength(0);
  });

  it("the size buttons step and reset the text size; a limit disables its button", () => {
    const { host, onZoom, onZoomTo } = draw({ zoom: 1.2 });
    const button = (tool: string) => host.querySelector<HTMLButtonElement>(`[data-tool="${tool}"]`)!;
    expect(button("zoom-reset").textContent).toBe("120 %");
    act(() => button("zoom-out").click());
    act(() => button("zoom-in").click());
    act(() => button("zoom-reset").click());
    expect(onZoom.mock.calls).toEqual([[-1], [1]]);
    expect(onZoomTo).toHaveBeenCalledWith(100);
    act(() => root!.render(createElement(ReadingTools, { editor: null, zoom: 1.7, onZoom, onZoomTo })));
    expect(button("zoom-in").disabled).toBe(true);
    expect(button("zoom-out").disabled).toBe(false);
  });

  it("the history button asks for the versions dialog, the focus button for the focus switch", () => {
    const { host } = draw();
    const heard: string[] = [];
    const listen = (event: Event) => { heard.push(event.type); event.preventDefault(); };
    document.addEventListener(WORK_HISTORY_EVENT, listen);
    document.addEventListener(FOCUS_MODE_EVENT, listen);
    act(() => host.querySelector<HTMLButtonElement>('[data-tool="history"]')!.click());
    act(() => host.querySelector<HTMLButtonElement>('[data-tool="focus"]')!.click());
    document.removeEventListener(WORK_HISTORY_EVENT, listen);
    document.removeEventListener(FOCUS_MODE_EVENT, listen);
    expect(heard).toEqual([WORK_HISTORY_EVENT, FOCUS_MODE_EVENT]);
  });

  it("no button of the row changes the text of the sheet", () => {
    const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2(), editable: false, content: {
      type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc1" }, content: [{ type: "text", text: "Ogledan tekst." }] }] } });
    const before = JSON.stringify(editor.getJSON());
    const { host } = draw({ editor: editor as never });
    for (const button of host.querySelectorAll<HTMLButtonElement>("button")) act(() => button.click());
    expect(JSON.stringify(editor.getJSON())).toBe(before);
    editor.destroy();
  });

  it("draws none of the writing tools: every action of the bar is on the omit list", () => {
    const groups = toolbarGroups({ canUndo: true, canRedo: true, block: "paragraph", bold: false, italic: false, bulletList: false, numberedList: false, quote: false, editable: true,
      underline: false, strike: false, sub: false, sup: false }, all());
    const ids = groups.flatMap((g) => g.actions.map((a) => a.id));
    expect(ids.length).toBeGreaterThan(10);
    for (const id of ids) expect(READING_OMIT).toContain(id);
    expect(READING_OMIT).toContain("marker");
  });
});
