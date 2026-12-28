// @vitest-environment jsdom
// ED-127: Umetni › Poveznica (prototype acad.js acLink, acLinkDel). Invented text and addresses.
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { createEditorExtensionsV3, createEditorExtensionsV4, NODE_ID_ATTRIBUTE } from "../../../../../editor-core/src/editor/schema";
import { applyLink, linkActive, linkAvailable, listLinks, normalizeHref, removeLink, removeLinkAt } from "./link-commands";

const ID = "00000000-0000-4000-8000-000000000001";
let editor: Editor | null = null;
afterEach(() => { editor?.destroy(); editor = null; });

function make(v4 = true) {
  editor = new Editor({
    element: document.createElement("div"), extensions: v4 ? createEditorExtensionsV4() : createEditorExtensionsV3(),
    content: { type: "doc", content: [
      { type: "paragraph", attrs: { [NODE_ID_ATTRIBUTE]: ID }, content: [{ type: "text", text: "Ogledni izvor na mreži." }] },
    ] },
  });
  return editor;
}
const links = (e: Editor) => JSON.stringify(e.getJSON()).match(/"href":"[^"]*"/g) ?? [];

describe("normalizeHref", () => {
  it("adds https:// or mailto: and keeps a scheme the student typed", () => {
    expect(normalizeHref(" primjer.invalid/a ")).toBe("https://primjer.invalid/a");
    expect(normalizeHref("netko@primjer.invalid")).toBe("mailto:netko@primjer.invalid");
    expect(normalizeHref("http://primjer.invalid")).toBe("http://primjer.invalid");
    expect(normalizeHref("javascript:alert(1)")).toBe("javascript:alert(1)");
  });
});

describe("Poveznica na označeni tekst (ED-127)", () => {
  it("puts the link on the selection and takes it off again, the text stays", () => {
    const e = make();
    expect(linkAvailable(e)).toBe(true);
    expect(applyLink(e, "primjer.invalid", { from: 12, to: 17 })).toBe("done");
    expect(links(e)).toEqual(['"href":"https://primjer.invalid"']);
    e.commands.setTextSelection(14);
    expect(linkActive(e)).toBe(true);
    expect(removeLink(e)).toBe(true);
    expect(links(e)).toEqual([]);
    expect(e.getText()).toBe("Ogledni izvor na mreži.");
  });
  it("asks for a selection and refuses an address the schema would not keep", () => {
    const e = make();
    e.commands.setTextSelection(3);
    expect(applyLink(e, "primjer.invalid")).toBe("noSelection");
    expect(applyLink(e, "javascript:alert(1)", { from: 12, to: 17 })).toBe("invalid");
    expect(applyLink(e, "primjer.invalid/a b", { from: 12, to: 17 })).toBe("invalid");
    expect(links(e)).toEqual([]);
  });
  it("is off on a v3 work, which has no link mark", () => {
    const e = make(false);
    expect(linkAvailable(e)).toBe(false);
    expect(applyLink(e, "primjer.invalid", { from: 12, to: 17 })).toBe("unavailable");
    expect(removeLink(e)).toBe(false);
  });
  it("ED-OGL-4: the typed text replaces the selection and carries the link", () => {
    const e = make();
    // "izvor" is 9 to 14 (the paragraph opens at 0, its text at 1).
    expect(applyLink(e, "primjer.invalid", { from: 9, to: 14 }, "novi izvor")).toBe("done");
    expect(e.getText()).toBe("Ogledni novi izvor na mreži.");
    expect(links(e)).toEqual(['"href":"https://primjer.invalid"']);
  });
  it.each(["<b>X</b>", "<p>čaj</p>", "A &amp; B < 2 > 1 🙂", "<br>"])(
    "ED-POB-96: the label %s replaces only the selection as literal text in one undo", (text) => {
      const e = make();
      const range = { from: 9, to: 14 };
      e.commands.setTextSelection(range);
      const before = e.getJSON();
      expect(applyLink(e, "primjer.invalid", range, text)).toBe("done");
      expect(e.getText()).toBe(`Ogledni ${text} na mreži.`);
      expect(listLinks(e)).toEqual([{ from: 9, to: 9 + text.length, text }]);
      expect(e.state.selection.from).toBe(9 + text.length);
      expect(e.state.selection.empty).toBe(true);
      expect(e.commands.undo()).toBe(true);
      expect(e.getJSON()).toEqual(before);
    },
  );

  it("keeps literal markup at a caret and leaves the original range intact on refusal", () => {
    const e = make();
    const text = "<i>čaj</i>";
    const before = e.getJSON();
    expect(applyLink(e, "javascript:alert(1)", { from: 9, to: 14 }, text)).toBe("invalid");
    expect(e.getJSON()).toEqual(before);
    expect(applyLink(e, "primjer.invalid", { from: 9, to: 9 }, text)).toBe("done");
    expect(e.getText()).toBe(`Ogledni ${text}izvor na mreži.`);
    expect(listLinks(e)).toEqual([{ from: 9, to: 9 + text.length, text }]);
    expect(e.commands.undo()).toBe(true);
    expect(e.getJSON()).toEqual(before);
  });

  it("ED-OGL-4: with nothing selected the typed text is written at the caret as a link", () => {
    const e = make();
    expect(applyLink(e, "primjer.invalid", { from: 5, to: 5 }, "poveznica")).toBe("done");
    expect(e.getText()).toContain("poveznica");
    expect(links(e)).toEqual(['"href":"https://primjer.invalid"']);
  });
  it("leaves the caret after the link: what is typed next stands beside it, not in it or instead of it", () => {
    for (const [range, text] of [[{ from: 1, to: 1 }, "upute"], [{ from: 1, to: 6 }, "upute"], [{ from: 1, to: 6 }, undefined]] as const) {
      const editor = make();
      expect(applyLink(editor, "primjer.hr", range, text)).toBe("done");
      const { empty, from } = editor.state.selection;
      expect(empty).toBe(true);
      editor.view.dispatch(editor.state.tr.insertText("+"));
      const plus = editor.state.doc.nodeAt(from)!;
      expect(plus.text!.startsWith("+")).toBe(true);
      expect(plus.marks).toEqual([]);
      expect(listLinks(editor)).toHaveLength(1);
    }
  });

  it("ED-OGL-12: lists every link with its text and takes one off by its span, the text stays", () => {
    const e = make();
    expect(listLinks(e)).toEqual([]);
    applyLink(e, "primjer.invalid", { from: 9, to: 14 });
    applyLink(e, "drugi.invalid", { from: 18, to: 22 });
    const all = listLinks(e);
    expect(all.map((l) => l.text)).toEqual(["izvor", "mreži".slice(0, 4)]);
    expect(removeLinkAt(e, all[0]!)).toBe(true);
    expect(listLinks(e).map((l) => l.text)).toEqual([all[1]!.text]);
    expect(e.getText()).toBe("Ogledni izvor na mreži.");
    expect(listLinks(make(false))).toEqual([]);
  });
  it("ED-OGL-4: a refused address leaves the text untouched", () => {
    const e = make();
    expect(applyLink(e, "javascript:alert(1)", { from: 12, to: 17 }, "novi izvor")).toBe("invalid");
    expect(e.getText()).toBe("Ogledni izvor na mreži.");
  });
});