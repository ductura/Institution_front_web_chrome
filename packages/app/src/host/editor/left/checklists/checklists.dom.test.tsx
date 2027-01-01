// @vitest-environment jsdom
// ED-POB-156: the items of the chosen list, a link that jumps to its paragraph and the count of the unlinked. All text is invented.
import { Editor, Node } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NODE_ID_ATTRIBUTE as id } from "../../../../../../editor-core/src/editor/interop";
import * as jump from "../../right/jump";
import { storageKey } from "../left-model";
import Checklists from "./Checklists";
import { LIST_KEYS, LISTS } from "./lists";
import { checklistsHr as t } from "./messages.hr";
import { parseChecklist, readPlaces, unlinkedCount } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const spec = (name: string) => Node.create({ name, group: "block", content: "inline*", addAttributes: () => ({ [id]: { default: null } }), parseHTML: () => [], renderHTML: () => ["div", 0] });
const block = (value: string, key: string) => ({ type: "paragraph", attrs: { [id]: key }, content: [{ type: "text", text: value }] });

describe("Checklists", () => {
  let root: Root;
  let host: HTMLElement;
  let editor: Editor;
  const button = (name: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
  const settle = () => act(() => new Promise<void>((done) => setTimeout(done, 500)));
  beforeEach(async () => {
    localStorage.clear();
    host = document.createElement("div"); document.body.append(host); root = createRoot(host);
    editor = new Editor({
      extensions: [Node.create({ name: "doc", topNode: true, content: "block+" }), Node.create({ name: "text", group: "inline" }), spec("paragraph")],
      content: { type: "doc", content: [block("Ogledni ustroj ispitivanja.", "p1"), block("Ogledni ishodi.", "p2")] },
    });
    editor.commands.setTextSelection(3);
    act(() => root.render(createElement(Checklists, { editor, workId: "w1" })));
    await settle();
  });
  afterEach(() => { act(() => root.unmount()); editor.destroy(); host.remove(); vi.restoreAllMocks(); });

  it("has the official number of items in every list", () => {
    expect(LIST_KEYS.map((k) => LISTS[k].items.length)).toEqual([30, 27, 22, 13]);
  });

  it("links an item to the paragraph at the caret, jumps to it and counts the rest", async () => {
    const item = LISTS.consort.items[0]!;
    const doc = editor.getJSON();
    const jumped = vi.spyOn(jump, "jumpToBlock").mockReturnValue(true);
    expect(host.textContent).toContain(t.unlinked(30, 30));
    act(() => button(t.linkLabel(item)).click());
    await settle();
    expect(host.textContent).toContain(t.unlinked(29, 30));
    act(() => button(t.go(item, "Ogledni ustroj ispitivanja.")).click());
    expect(jumped).toHaveBeenCalledWith(editor, 0);
    expect(editor.getJSON()).toEqual(doc);
    expect(localStorage.getItem(storageKey("checklist", "w1"))).toContain("p1");
    act(() => button(t.unlinkLabel(item)).click());
    await settle();
    expect(host.textContent).toContain(t.unlinked(30, 30));
  });

  it("counts a link to a removed paragraph as unlinked and drops what is malformed", () => {
    const { byId } = readPlaces(editor.state.doc, 0);
    expect(unlinkedCount({ list: "care", links: { "care.1": "p2", "care.2": "gone" } }, byId)).toBe(12);
    expect(parseChecklist(null)).toEqual({ list: "consort", links: {} });
    expect(parseChecklist({ list: "x", links: { "strobe.1": 4, "strobe.2": "p1", other: "p1" } })).toEqual({ list: "consort", links: { "strobe.2": "p1" } });
  });
});
