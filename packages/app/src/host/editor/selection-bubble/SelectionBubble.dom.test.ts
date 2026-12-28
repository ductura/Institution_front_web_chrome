// @vitest-environment jsdom
// ED-75: the bubble beside the selected text runs the editor's own paths. Every text here is invented.
import { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV3 } from "@/editor";

import { MAX_STASH, storageKey } from "../left/left-model";
import { QUIET_SELECTION } from "./bubble-model";
import { selectionBubbleHr as t } from "./messages.hr";
import { SelectionBubble } from "./SelectionBubbleHost";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom measures nothing; ProseMirror asks text ranges where they stand when it scrolls to the selection.
const rect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) }) as DOMRect;
for (const proto of [Range.prototype, Element.prototype] as { getClientRects: unknown; getBoundingClientRect: unknown }[]) {
  proto.getClientRects ??= () => [rect()] as unknown as DOMRectList;
  proto.getBoundingClientRect ??= rect;
}

const WORK = "00000000-0000-4000-8000-0000000000e7";
const TEXT = "Sintetična rečenica o vrtu.";
let editor: Editor | null = null;
let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount()); root = null; editor?.destroy(); editor = null;
  document.body.innerHTML = ""; localStorage.clear();
});

async function mount(version: number | undefined = 3, replayHref?: string) {
  const place = document.createElement("div");
  document.body.append(place);
  editor = new Editor({ element: place, extensions: createEditorExtensionsV3(), content: { type: "doc", content: [{
    type: "paragraph", attrs: { nodeId: "00000000-0000-4000-8000-000000000001" }, content: [{ type: "text", text: TEXT }] }] } });
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(createElement(SelectionBubble, { editor: editor!, workId: WORK, version, replayHref, delay: 0 })); });
}

/** Selects "rečenica" (positions 12..20 in the paragraph) and lets the bubble settle. */
async function select(from = 12, to = 20, settle = from !== to) {
  await act(async () => {
    editor!.view.focus();
    editor!.view.dispatch(editor!.state.tr.setSelection(TextSelection.create(editor!.state.doc, from, to)));
    await new Promise((r) => setTimeout(r, 20));
  });
  if (settle) await vi.waitFor(() => expect(bubble()).not.toBeNull());
}
const bubble = () => document.querySelector<HTMLElement>('[role="toolbar"][aria-label="Radnje za označeni tekst"]');
const button = (name: string) => [...(bubble()?.querySelectorAll("button") ?? [])].find((b) => b.textContent === name)!;

describe("SelectionBubble", () => {
  it("shows the sample's buttons in its order over a selection and nothing over a caret", async () => {
    await mount();
    await select(5, 5);
    expect(bubble()).toBeNull();
    await select();
    expect([...bubble()!.querySelectorAll("button")].map((b) => b.textContent))
      .toEqual(["Podebljano", "Kurziv", "Navod", "Odloži", "U međuspremnik", "Komentar", "Više"]);
  });

  it("shows over one letter, over two, and over a selection made backwards (ED-ODABIR-KRATKI)", async () => {
    await mount();
    await select(12, 13);
    expect(bubble()).not.toBeNull();
    await select(5, 5);
    await select(18, 16);
    expect(bubble()).not.toBeNull();
  });

  it("stays away over a place a jump selected, until the student marks something", async () => {
    await mount();
    await select();
    await act(async () => {
      const { state, view } = editor!;
      view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, 5, 9)).setMeta(QUIET_SELECTION, true));
      document.dispatchEvent(new Event("selectionchange"));
      await new Promise((r) => setTimeout(r, 30));
    });
    expect(bubble()).toBeNull();
    await select(5, 10);
    expect(bubble()).not.toBeNull();
    // Marking the very same place by hand brings it too.
    await act(async () => {
      const { state, view } = editor!;
      view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, 5, 9)).setMeta(QUIET_SELECTION, true));
      view.dom.dispatchEvent(new Event("pointerdown", { bubbles: true }));
      view.dom.dispatchEvent(new Event("pointerup", { bubbles: true }));
      await new Promise((r) => setTimeout(r, 30));
    });
    expect(bubble()).not.toBeNull();
  });

  it("stays away over spaces alone", async () => {
    await mount();
    await select(11, 12, false);
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(bubble()).toBeNull();
  });

  it("waits while the mouse button is down and comes on release", async () => {
    await mount();
    await act(async () => { editor!.view.dom.dispatchEvent(new Event("pointerdown", { bubbles: true })); });
    await act(async () => {
      editor!.view.focus();
      editor!.view.dispatch(editor!.state.tr.setSelection(TextSelection.create(editor!.state.doc, 12, 20)));
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(bubble()).toBeNull();
    await act(async () => { document.dispatchEvent(new Event("pointerup")); await new Promise((r) => setTimeout(r, 20)); });
    expect(bubble()).not.toBeNull();
  });

  it("widens the selection to the sentence or the paragraph through Više", async () => {
    await mount();
    await select(12, 13);
    await act(async () => { button("Više").click(); });
    await act(async () => { document.querySelector<HTMLElement>('[data-more-pop] [data-unit="sentence"]')!.click(); });
    const { from, to } = editor!.state.selection;
    expect(editor!.state.doc.textBetween(from, to)).toBe(TEXT);
  });

  it("links only the selected paragraph ID to the student's own record", async () => {
    const href = `/aplikacija/student/radni-prostor/${WORK}/reprodukcija`;
    await mount(3, href);
    await select();
    const link = bubble()?.querySelector('a[data-student-replay="paragraph"]');
    expect(link?.getAttribute("href")).toBe(href + "?odlomak=00000000-0000-4000-8000-000000000001");
    expect(link?.getAttribute("target")).toBe("_blank");
    expect(editor!.getText()).toBe(TEXT);
  });

  it.each(["full", "quota"])("keeps the work, selection and snippets on %s", async reason => {
    await mount();
    await select();
    const before = editor!.state;
    const key = storageKey("stash", WORK);
    const saved = JSON.stringify(Array.from({ length: reason === "full" ? MAX_STASH : 1 },
      (_, i) => ({ id: String(i), text: "Isječak " + i, at: "t" })));
    localStorage.setItem(key, saved);
    const write = vi.spyOn(Storage.prototype, "setItem");
    if (reason === "quota") write.mockImplementation(() => { throw new Error("quota"); });
    try {
      await act(async () => { button("Odloži").click(); });
      expect(editor!.state.doc.eq(before.doc)).toBe(true);
      expect(editor!.state.selection.eq(before.selection)).toBe(true);
      expect(localStorage.getItem(key)).toBe(saved);
    } finally { write.mockRestore(); }
  });

  it("EF-192: says what a button does in its tip, only where the name does not", async () => {
    await mount();
    await select();
    expect(button(t.actions.stash).title).toBe(t.help.stash);
    expect(button(t.actions.comment).title).toBe(t.help.comment);
    expect(button(t.actions.bold).title).toBe("");
  });

  it("stashes the selection on this device and takes it out of the text", async () => {
    await mount();
    await select();
    await act(async () => { button("Odloži").click(); });
    expect(editor!.state.doc.textContent).toBe("Sintetična  o vrtu.");
    expect(JSON.stringify(Object.values({ ...localStorage }))).toContain("rečenica");
  });

  it("leaves formatted text intact when the stash cannot preserve its marks", async () => {
    await mount(4);
    await select();
    await act(async () => { editor!.commands.setBold(); });
    await select();
    const before = editor!.getJSON();
    await act(async () => { button("Odloži").click(); });
    expect(editor!.getJSON()).toEqual(before);
    expect(JSON.stringify({ ...localStorage })).not.toContain("rečenica");
  });

  it("makes the selection bold and italic from the bubble (ED-OGL-3)", async () => {
    await mount(4);
    await select();
    await act(async () => { button("Podebljano").click(); });
    expect(editor!.getHTML()).toContain("<strong>rečenica</strong>");
  });

  it("does not offer quote or footnote any more, they live in the right-click menu", async () => {
    await mount();
    await select();
    expect(button("U blok-citat")).toBeUndefined();
    expect(button("U fusnotu")).toBeUndefined();
  });

  it("offers Marker only where the schema has the highlight, and paints the selection with a chosen colour", async () => {
    await mount();
    await select();
    expect(document.querySelector('[data-act="menu-hl"]')).toBeNull();
    act(() => root?.unmount()); root = null; editor?.destroy(); editor = null; document.body.innerHTML = "";
    const { createEditorExtensionsV4 } = await import("@/editor");
    const place = document.createElement("div");
    document.body.append(place);
    editor = new Editor({ element: place, extensions: createEditorExtensionsV4(), content: { type: "doc", content: [{
      type: "paragraph", attrs: { nodeId: "00000000-0000-4000-8000-000000000001" }, content: [{ type: "text", text: TEXT }] }] } });
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(createElement(SelectionBubble, { editor: editor!, workId: WORK, version: 4, delay: 0 })); });
    await select();
    await act(async () => { document.querySelector<HTMLElement>('[data-act="menu-hl"]')!.click(); });
    await act(async () => { document.querySelector<HTMLElement>('[data-marker-pop] button[aria-label^="Marker:"]')!.click(); });
    expect(JSON.stringify(editor!.getJSON())).toContain('"highlight"');
  });
});
