// @vitest-environment jsdom
// ED-POB-11: one line after an ordinary paste that lost a part of its look, and none when nothing was lost. The pastes
// go through the editor of a work, as its clipboard hands them over. Invented texts only.
import { Editor, type JSONContent } from "@tiptap/core";
import { DOMSerializer } from "@tiptap/pm/model";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { findForbiddenTerms } from "../../../../../../scripts/forbidden-terms/terms.ts";
import { FIXTURE_V4 } from "../../../../../editor-core/src/document/document/fixture-v4";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { canonicalToTiptapV4 } from "../../../../../editor-core/src/editor/interop-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { RECORDED_MS } from "../paste-what/PasteWhatHost";
import { pasteFormatHr as t } from "./messages.hr";
import { PasteFormat } from "./PasteFormatHost";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const rect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) }) as DOMRect;
for (const proto of [Range.prototype, Element.prototype] as { getClientRects: unknown; getBoundingClientRect: unknown }[]) {
  proto.getClientRects ??= () => [rect()] as unknown as DOMRectList;
  proto.getBoundingClientRect ??= rect;
}

let root: Root | undefined;
let editor: Editor;
afterEach(() => { vi.useRealTimers(); act(() => root?.unmount()); editor?.destroy(); document.body.innerHTML = ""; });

const mount = async (content: JSONContent, extensions = createEditorExtensionsV5()) => {
  editor = new Editor({ element: document.body.appendChild(document.createElement("div")), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions, content });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => { root!.render(h(PasteFormat, { editor })); });
};
const line = (text = ""): JSONContent => ({ type: "doc", content: [{ type: "paragraph", ...(text ? { content: [{ type: "text", text }] } : {}) }] });
const paste = async (html: string, { at = editor.view.dom as Element, shiftKey = false } = {}) => {
  const text = new DOMParser().parseFromString(html, "text/html").body.textContent;
  const key = { key: "v", keyCode: 86, ctrlKey: true, shiftKey, bubbles: true, cancelable: true };
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", { value: { getData: (kind: string) => (kind === "text/plain" ? text : kind === "text/html" ? html : ""), types: ["text/plain", "text/html"], files: [] } });
  await act(async () => {
    at.dispatchEvent(new KeyboardEvent("keydown", key));
    at.dispatchEvent(event);
    at.dispatchEvent(new KeyboardEvent("keyup", { ...key, shiftKey: false }));
    await (vi.isFakeTimers() ? vi.advanceTimersByTimeAsync(0) : new Promise((r) => setTimeout(r, 0)));
  });
};
const said = () => document.querySelector("[data-paste-format]")?.textContent ?? null;
const word = (body: string) => `<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><meta name=Generator content="Microsoft Word 15"><style>p.MsoNormal{mso-style-parent:""}</style></head><body>${body}</body></html>`;

describe("a paste that kept its look", () => {
  it.each([
    ["words alone", "<p>Ogledni mlin</p>"],
    ["bold and italic from Word", word("<p class=MsoNormal><b>Ogledni</b> <i>mlin</i><o:p></o:p></p>")],
    ["one typeface, size and colour over the whole of a page", '<p style="font: 14px Georgia; color: rgb(32, 33, 34); background-color: rgb(250, 250, 250); text-align: start">Ogledni <b>mlin</b> radi</p>'],
    ["the wrapper of Google Docs", '<b style="font-weight:normal"><p><span style="font-size:11pt;font-family:Arial;color:#000000;font-weight:400;font-style:normal;text-decoration:none">Ogledni mlin </span><span style="font-size:11pt;font-family:Arial;color:#000000;font-weight:700">radi</span></p></b>'],
    ["black beside the colour of plain text", word("<p class=MsoNormal><span style='color:black'>Ogledni</span> mlin</p>")],
    ["a heading with its own size", '<h2 style="font-size: 24px; color: navy; font-weight: 600">Mlin</h2><p style="font-size: 16px">Ogledni mlin</p>'],
    ["a list of Word", word("<p class=MsoListParagraph style='mso-list:l0 level1 lfo1'><span style='font-family:Symbol'><span style='mso-list:Ignore'>·<span style='font:7.0pt \"Times New Roman\"'>&nbsp;</span></span></span>Ogledni mlin</p>")],
    ["a link with its colour and line", '<p>Ogledni <a href="https://primjer.hr/"><span style="color:#0563C1"><u>mlin</u></span></a></p>'],
    ["a centred paragraph from Word", word("<p class=MsoNormal align=center style='text-align:center'>Ogledni mlin</p>")],
    ["a justified paragraph from Word", word("<p class=MsoNormal style='text-align:justify'>Ogledni mlin</p>")],
    ["struck words", "<p>Ogledni <s>stari</s> mlin</p>"],
    ["a table, its numbers to the right", '<table><tr><td>Mlin</td><td align="right">Godina</td></tr><tr><td>Ogledni</td><td align="right">1890</td></tr></table>'],
    ["a picture, which has an offer of its own", '<p>Ogledni mlin</p><img src="https://primjer.hr/mlin.png">'],
  ])("%s", async (_, html) => {
    await mount(line());
    await paste(html);
    expect(editor.state.doc.textContent + JSON.stringify(editor.getJSON())).toMatch(/mlin/iu);
    expect(said()).toBeNull();
  });

  it("in the middle of a sentence, over chosen words that were bold", async () => {
    await mount(line("Uvod. Kraj."));
    editor.chain().setTextSelection({ from: 1, to: 6 }).toggleBold().run();
    await paste("<p><strong>Ogledni mlin</strong></p>");
    expect(said()).toBeNull();
  });

  it("the text of a work copied into it", async () => {
    await mount(canonicalToTiptapV4(FIXTURE_V4) as JSONContent, createEditorExtensionsV4());
    const box = document.createElement("div");
    box.append(DOMSerializer.fromSchema(editor.schema).serializeFragment(editor.state.doc.content));
    editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    await paste(box.innerHTML);
    expect(said()).toBeNull();
  });
});

describe("a paste that lost a part of its look", () => {
  it.each([
    ["a colour of some words", word("<p class=MsoNormal>Ogledni <span style='color:red'>mlin</span></p>")],
    ["a size of some words", word("<p class=MsoNormal>Ogledni <span style='font-size:20.0pt'>mlin</span></p>")],
    ["a typeface of some words", '<p>Ogledni <font face="Arial">mlin</font></p>'],
    ["underlined words", "<p>Ogledni <u>mlin</u></p>"],
    ["marked words", word("<p class=MsoNormal>Ogledni <span style='background:yellow;mso-highlight:yellow'>mlin</span></p>")],
    ["marked words of a page", '<p>Ogledni <span style="background-color: rgb(255, 242, 204)">mlin</span></p>'],
    ["a small heading", "<h5>Mlin</h5><p>Ogledni mlin</p>"],
    ["bold words of a table", "<table><tr><td>Mlin</td><td>Godina</td></tr><tr><td><b>Ogledni</b></td><td>1890</td></tr></table>"],
  ])("%s", async (_, html) => {
    await mount(line());
    await paste(html);
    expect(said()).toBe(t.lost);
  });

  it("says nothing of justified paragraphs in a work without alignment, and does of centred and right ones", async () => {
    await mount(line(), createEditorExtensionsV4());
    const paragraph = (align: string) => `<p class=MsoNormal style='text-align:${align}'>Ogledni mlin</p>`;
    for (const html of [word(paragraph("justify")), '<p align="justify">Ogledni mlin</p>', '<div style="text-align:center"><p style="text-align:justify">Ogledni mlin</p></div>']) {
      await paste(html);
      expect(said()).toBeNull();
    }
    for (const align of ["center", "right"]) {
      await paste(word(paragraph("justify") + paragraph(align)));
      expect(said()).toBe(t.lost);
      await paste(word(paragraph("justify")));
      expect(said()).toBeNull();
    }
  });

  it("struck words and the alignment of a work that has neither", async () => {
    await mount(line(), createEditorExtensionsV4());
    await paste("<p>Ogledni <s>stari</s> mlin</p>");
    expect(said()).toBe(t.lost);
    await paste('<p align="center">Ogledni mlin</p>');
    expect(said()).toBe(t.lost);
  });

  it("the formatting of anything pasted into a cell", async () => {
    await mount({ type: "doc", content: [...line().content!, { type: "table", attrs: { rows: [["a", "b"], ["c", "d"]], header: true, stripes: false, landscape: false } }, ...line().content!] });
    const cell = editor.view.dom.querySelector("td")!;
    getSelection()!.setPosition(cell, 0);
    await paste("<p>Ogledni mlin</p>", { at: cell });
    expect(cell.textContent).toContain("Ogledni mlin");
    expect(said()).toBeNull();
    await paste("<p>Ogledni <b>mlin</b></p>", { at: cell });
    expect(said()).toBe(t.lost);
  });
});

describe("the line", () => {
  const RED = '<p>Ogledni <span style="color:red">mlin</span></p>';
  it("is not said when plain text was asked for, nor when the paste changed nothing", async () => {
    await mount(line());
    await paste(RED, { shiftKey: true });
    expect(editor.state.doc.textContent).toContain("mlin");
    expect(said()).toBeNull();
    editor.registerPlugin(new (await import("@tiptap/pm/state")).Plugin({ props: { handlePaste: () => true } }), (plugin, all) => [plugin, ...all]);
    await paste(RED);
    expect(said()).toBeNull();
  });
  it("goes with the next change, with the next paste and by itself", async () => {
    await mount(line());
    await paste(RED);
    expect(document.querySelector("[data-paste-format]")!.getAttribute("role")).toBe("status");
    await act(async () => { editor.commands.insertContent("x"); });
    expect(said()).toBeNull();
    await paste(RED);
    expect(said()).toBe(t.lost);
    await paste("<p>Ogledni mlin</p>");
    expect(said()).toBeNull();
    vi.useFakeTimers();
    await paste(RED);
    await act(async () => { await vi.advanceTimersByTimeAsync(RECORDED_MS - 100); });
    expect(said()).toBe(t.lost);
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    expect(said()).toBeNull();
  });
  it("holds no forbidden term", () => { expect(findForbiddenTerms(t.lost)).toEqual([]); });
});
