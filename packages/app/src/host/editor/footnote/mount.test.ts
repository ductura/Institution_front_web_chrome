// @vitest-environment jsdom
// PIL-K-FUSNOTA: the student's editor opens the host's footnote dialog; inserting and
// editing a footnote gives the same document as the copied dialog did, and closing the
// dialog returns the caret to the text.
import { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, createElement, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV3, createEditorExtensionsV4, NODE_ID_ATTRIBUTE } from "../../../../../editor-core/src/editor/schema";
import { FootnoteDialog } from "../../../../../../src/components/editor/footnotes/FootnoteDialog.tsx";
import { useV3EditorDialogs } from "../../../../../../src/components/editor/footnotes/useV3EditorDialogs.tsx";
import { FootnoteDialogHost } from "./FootnoteHost";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as { requestAnimationFrame?: (cb: () => void) => number }).requestAnimationFrame = (cb) => { cb(); return 0; };

// jsdom has no modal <dialog>: open/close just toggle the attribute.
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

const ID = "00000000-0000-4000-8000-000000000001";
let mount: HTMLDivElement | null = null;
let editor: Editor | null = null;
afterEach(() => { mount?.remove(); mount = null; editor?.destroy(); editor = null; });

const button = (label: string) => Array.from(document.querySelectorAll("button")).find((b) => b.textContent === label);
const click = async (label: string) => { const b = button(label); expect(b, label).toBeTruthy(); await act(async () => { b!.click(); }); };
const type = async (value: string) => {
  const field = document.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

/** Runs insert then edit through the hook with the given dialog; returns the documents after each step. */
async function run(Dialog: ComponentType<never>) {
  const element = document.createElement("div");
  document.body.append(element);
  editor = new Editor({
    element, extensions: createEditorExtensionsV3(),
    content: { type: "doc", content: [{ type: "paragraph", attrs: { [NODE_ID_ATTRIBUTE]: ID }, content: [{ type: "text", text: "Ogledni odlomak." }] }] },
  });
  editor.commands.setTextSelection(5);
  let open: ((kind: "footnote" | "crossReference") => boolean) | undefined;
  const Harness = () => {
    const v3 = useV3EditorDialogs(editor, 3, Dialog as never);
    open = v3.openInsert;
    return createElement("div", null, v3.dialog);
  };
  mount = document.createElement("div");
  document.body.append(mount);
  const root = createRoot(mount);
  await act(async () => { root.render(createElement(Harness)); });

  await act(async () => { open!("footnote"); });
  await type("Prva ogledna napomena.");
  await click("Umetni");
  const inserted = JSON.stringify(editor.getJSON());
  const focusAfterInsert = editor.view.dom.contains(document.activeElement);

  let at = -1;
  editor.state.doc.descendants((node, p) => { if (node.type.name === "footnote") at = p; });
  expect(at).toBeGreaterThan(-1);
  await act(async () => {
    editor!.view.dispatch(editor!.state.tr.setSelection(NodeSelection.create(editor!.state.doc, at)));
    editor!.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  });
  await click("Uredi");
  await type("Druga ogledna napomena.");
  await click("Spremi");
  const edited = JSON.stringify(editor.getJSON());
  const focusAfterEdit = editor.view.dom.contains(document.activeElement);
  await act(async () => { root.unmount(); });
  return { inserted, edited, focusAfterInsert, focusAfterEdit };
}

describe("footnote dialog in the editor", () => {
  it("gives the same document nodes with the host dialog as with the copied one", async () => {
    const before = await run(FootnoteDialog as never);
    mount?.remove(); editor?.destroy();
    const after = await run(FootnoteDialogHost as never);
    expect(after.inserted).toBe(before.inserted);
    expect(after.edited).toBe(before.edited);
    expect(after.inserted).toContain("Prva ogledna napomena.");
    expect(after.edited).toContain("Druga ogledna napomena.");
    expect(after.edited).not.toContain("Prva ogledna napomena.");
  });

  it("returns focus to the editor when the dialog closes", async () => {
    const after = await run(FootnoteDialogHost as never);
    expect(after.focusAfterInsert).toBe(true);
    expect(after.focusAfterEdit).toBe(true);
  });
});

/** Opens the insert dialog on a focused editor, types, dismisses it with `dismiss`; returns what is left. */
async function openThenDismiss(dismiss: () => Promise<void>) {
  const element = document.createElement("div");
  document.body.append(element);
  editor = new Editor({
    element, extensions: createEditorExtensionsV3(),
    content: { type: "doc", content: [{ type: "paragraph", attrs: { [NODE_ID_ATTRIBUTE]: ID }, content: [{ type: "text", text: "Ogledni odlomak." }] }] },
  });
  editor.commands.setTextSelection(5);
  editor.view.focus();
  const before = JSON.stringify(editor.getJSON());
  let open: ((kind: "footnote" | "crossReference") => boolean) | undefined;
  const Harness = () => {
    const v3 = useV3EditorDialogs(editor, 3, FootnoteDialogHost as never);
    open = v3.openInsert;
    return createElement("div", null, v3.dialog);
  };
  mount = document.createElement("div");
  document.body.append(mount);
  const root = createRoot(mount);
  await act(async () => { root.render(createElement(Harness)); });
  await act(async () => { open!("footnote"); });
  expect(document.querySelector("dialog")).toBeTruthy();
  await type("Ogledna napomena koja se ne umeće.");
  await dismiss();
  const result = {
    dialogGone: document.querySelector("dialog") === null,
    unchanged: JSON.stringify(editor.getJSON()) === before,
    focusInEditor: editor.view.dom.contains(document.activeElement),
  };
  await act(async () => { root.unmount(); });
  return result;
}

describe("dismissing the footnote dialog", () => {
  it("Odustani closes it, inserts nothing and returns the focus to the editor", async () => {
    expect(await openThenDismiss(() => click("Odustani"))).toEqual({ dialogGone: true, unchanged: true, focusInEditor: true });
  });

  it("Escape closes it, inserts nothing and returns the focus to the editor", async () => {
    const escape = async () => {
      await act(async () => { document.querySelector("dialog")!.dispatchEvent(new Event("cancel", { bubbles: false, cancelable: true })); });
    };
    expect(await openThenDismiss(escape)).toEqual({ dialogGone: true, unchanged: true, focusInEditor: true });
  });
});

describe("the student's editor", () => {
  const read = (...p: string[]) => readFileSync(join(import.meta.dirname, ...p), "utf8");
  it("passes the host dialog to the page and no longer relies on the copied one", () => {
    expect(read("..", "..", "student", "WorkEditorPage.tsx")).toMatch(/footnoteDialog=\{FootnoteDialogHost\}/);
  });
});

/** INT-24: the visible footnote mark is a button that opens the dialog by keyboard; the number is display only. */
describe("footnote mark in the editor", () => {
  async function setUp() {
    const element = document.createElement("div");
    document.body.append(element);
    editor = new Editor({
      element, extensions: createEditorExtensionsV3(),
      content: { type: "doc", content: [{ type: "paragraph", attrs: { [NODE_ID_ATTRIBUTE]: ID }, content: [
        { type: "text", text: "Ogledni odlomak." },
        { type: "footnote", attrs: { text: "Prva ogledna napomena." } },
        { type: "footnote", attrs: { text: "Druga ogledna napomena." } },
      ] }] },
    });
    const Harness = () => createElement("div", null, useV3EditorDialogs(editor, 3, FootnoteDialogHost as never).dialog);
    mount = document.createElement("div");
    document.body.append(mount);
    const root = createRoot(mount);
    await act(async () => { root.render(createElement(Harness)); });
    return root;
  }
  const marks = () => Array.from(editor!.view.dom.querySelectorAll<HTMLElement>("span[data-footnote]"));

  it.each(["Enter", " "])("%j opens a preview anchored to the second mark; Escape restores its focus", async (key) => {
    const root = await setUp();
    const before = JSON.stringify(editor!.getJSON());
    const mark = marks()[1]!;
    expect(mark.getAttribute("aria-label")).toBe("Fusnota 2");
    await act(async () => { mark.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); });
    const preview = document.querySelector('[role="dialog"][aria-label="Fusnota 2"]');
    expect(preview?.textContent).toContain("Druga ogledna napomena.");
    expect(preview?.contains(document.activeElement)).toBe(true);
    expect(document.querySelector("dialog")).toBeNull();
    await act(async () => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true })); });
    expect(document.activeElement).toBe(mark);
    expect(preview?.isConnected).toBe(false);
    expect(JSON.stringify(editor!.getJSON())).toBe(before);
    await act(async () => { root.unmount(); });
  });

  // ED-POB-96: the text changes in the small window beside the mark.
  const open = async () => {
    const root = await setUp();
    await act(async () => { marks()[1]!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); });
    await click("Uredi");
    expect(document.querySelector("dialog")).toBeNull();
    expect(document.activeElement).toBe(document.querySelector('[role="dialog"][aria-label="Fusnota 2"] textarea'));
    return root;
  };
  const outside = () => act(async () => { document.body.dispatchEvent(new Event("pointerdown", { bubbles: true })); });
  const notes = () => marks().map((mark) => mark.getAttribute("data-text"));
  const [FIRST, SECOND] = ["Prva ogledna napomena.", "Druga ogledna napomena."];

  it("a click outside keeps the new text, Escape leaves the old one", async () => {
    let root = await open();
    await type("Nova ogledna napomena.");
    await outside();
    expect(notes()).toEqual([FIRST, "Nova ogledna napomena."]);
    expect(document.querySelector("[role=dialog]")).toBeNull();
    await act(async () => { root.unmount(); });
    mount?.remove(); editor?.destroy();
    root = await open();
    await type("Nova ogledna napomena.");
    await act(async () => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true })); });
    expect(notes()).toEqual([FIRST, SECOND]);
    expect(document.activeElement).toBe(marks()[1]);
    await act(async () => { root.unmount(); });
  });

  it("an emptied note goes only by its button, and a text that is too long stays in the window", async () => {
    let root = await open();
    await type("x".repeat(2001));
    await outside();
    expect(document.querySelector("textarea")?.value).toHaveLength(2001);
    await type("");
    await outside();
    expect(notes()).toEqual([FIRST, SECOND]);
    await act(async () => { root.unmount(); });
    mount?.remove(); editor?.destroy();
    root = await open();
    await type("");
    await click("Ukloni");
    expect(notes()).toEqual([FIRST]);
    await act(async () => { root.unmount(); });
  });

  it("another key on the mark opens nothing", async () => {
    const root = await setUp();
    await act(async () => { marks()[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true, cancelable: true })); });
    expect(document.querySelector("dialog, [role=dialog]")).toBeNull();
    await act(async () => { root.unmount(); });
  });
});

describe("cross-reference jump", () => {
  it.each(["touch", "keyboard"])("follows a figure by %s without editing or misplacing focus", async (input) => {
    const element = document.createElement("div");
    document.body.append(element);
    editor = new Editor({
      element, extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS,
      content: { type: "doc", content: [
        { type: "paragraph", attrs: { nodeId: "00000000-0000-4000-8000-000000000002" }, content: [{ type: "crossReference", attrs: { targetId: ID } }] },
        { type: "image", attrs: { nodeId: ID, title: "Ogledni prikaz", widthPercent: 50, align: "center",
          attachmentId: "", attachmentSha256: "", landscape: false } },
        { type: "paragraph", attrs: { nodeId: "00000000-0000-4000-8000-000000000003" } },
      ] },
    });
    const before = JSON.stringify(editor.getJSON());
    const Harness = () => createElement("div", null, useV3EditorDialogs(editor, 4).dialog);
    mount = document.createElement("div");
    document.body.append(mount);
    const root = createRoot(mount);
    try {
      await act(async () => { root.render(createElement(Harness)); });
      const marker = editor.view.dom.querySelector<HTMLElement>("[data-cross-reference]")!;
      const figure = editor.view.nodeDOM(editor.state.doc.firstChild!.nodeSize) as HTMLElement;
      let scrolled = false;
      figure.scrollIntoView = () => { scrolled = true; };
      await act(async () => {
        if (input === "touch") {
          const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
          marker.dispatchEvent(down);
          expect(down.defaultPrevented).toBe(true);
          marker.click();
        } else marker.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      });
      const follow = button("Idi na cilj")!;
      expect(document.activeElement).toBe(follow);
      if (input === "touch") {
        const press = new Event("pointerdown", { bubbles: true });
        Object.defineProperty(press, "pointerType", { value: "touch" });
        await act(async () => {
          follow.dispatchEvent(press);
          follow.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
        });
        expect(editor.view.hasFocus()).toBe(false);
      } else await click("Idi na cilj");
      expect(scrolled).toBe(true);
      expect(editor.state.selection).toBeInstanceOf(NodeSelection);
      expect(editor.state.selection.from).toBe(editor.state.doc.firstChild!.nodeSize);
      expect(JSON.stringify(editor.getJSON())).toBe(before);
    } finally {
      await act(async () => { root.unmount(); });
      element.remove();
    }
  });
});

describe("cross-reference target (ED-POB-96)", () => {
  const second = "00000000-0000-4000-8000-000000000004";
  it.each([["a live", ID], ["a broken", "00000000-0000-4000-8000-00000000000a"]])("%s reference is pointed to another place where it stands", async (_name, targetId) => {
    const element = document.createElement("div");
    document.body.append(element);
    const heading = (nodeId: string, text: string) => ({ type: "heading", attrs: { nodeId, level: 2 }, content: [{ type: "text", text }] });
    editor = new Editor({ element, extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS, content: { type: "doc", content: [
      heading(ID, "Prvo ogledno"), heading(second, "Drugo ogledno"),
      { type: "paragraph", attrs: { nodeId: "00000000-0000-4000-8000-000000000002" }, content: [{ type: "text", text: "Vidi " }, { type: "crossReference", attrs: { targetId } }, { type: "text", text: "." }] },
    ] } });
    const Harness = () => createElement("div", null, useV3EditorDialogs(editor, 4).dialog);
    mount = document.createElement("div");
    document.body.append(mount);
    const root = createRoot(mount);
    await act(async () => { root.render(createElement(Harness)); });
    await act(async () => { editor!.view.dom.querySelector("[data-cross-reference]")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); });
    await click("Promijeni cilj");
    const window = document.querySelector('[role="dialog"][aria-label="Promijeni cilj"]')!;
    // The place it points to now is not offered again.
    expect(window.textContent?.includes("Prvo ogledno")).toBe(targetId !== ID);
    expect(window.contains(document.activeElement)).toBe(true);
    await act(async () => { Array.from(window.querySelectorAll("button")).find((b) => b.textContent?.includes("Drugo ogledno"))!.click(); });
    expect(editor.view.dom.querySelector("[data-cross-reference]")!.getAttribute("data-target-id")).toBe(second);
    expect(editor.state.doc.lastChild!.childCount).toBe(3);
    expect(document.querySelector("[role=dialog]")).toBeNull();
    await act(async () => { root.unmount(); });
    element.remove();
  });
});
