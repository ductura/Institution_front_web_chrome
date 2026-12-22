// @vitest-environment jsdom
// ED-PARITET-STUDENT 2.67: "Druga varijanta odlomka". Invented text.
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { createEditorExtensionsV3 } from "@/editor";
import { takeAskedComment } from "../comments/ask-comment";
import { VariantDialog } from "./VariantDialog";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

let root: Root | null = null;
let editor: Editor | null = null;
let closed = false;
afterEach(() => {
  act(() => root?.unmount());
  root = null; editor?.destroy(); editor = null; closed = false;
  document.body.replaceChildren(); localStorage.clear(); takeAskedComment();
});

const text = (value: string, ...marks: string[]) => ({ type: "text", text: value, ...(marks.length ? { marks: marks.map((type) => ({ type })) } : {}) });
const LEVEL = { type: "heading", attrs: { level: 1 }, content: [text("Uvod")] };

function open(content: object[], at: number) {
  editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(), content: { type: "doc", content } });
  editor.commands.setTextSelection(at);
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const show = (node: Parameters<Root["render"]>[0]) => act(() => root!.render(node));
  show(h(VariantDialog, { editor, workId: "w", onClose: () => { closed = true; } }));
}
const dialog = () => document.querySelector("dialog");
const press = (name: string) => act(() => [...document.querySelectorAll("button")].find((b) => b.textContent === name)!.click());
const write = (value: string) => act(() => {
  const field = document.querySelector("textarea")!;
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, value);
  field.dispatchEvent(new Event("input", { bubbles: true }));
});
const kept = () => Object.values({ ...localStorage }).join();

describe("Druga varijanta odlomka", () => {
  it("asks for the cursor in a paragraph when it stands in a heading", () => {
    open([LEVEL], 2);
    expect(dialog()!.querySelector("h2")!.textContent).toBe("Varijanta odlomka");
    expect(dialog()!.textContent).toContain("Postavi kursor u odlomak");
    expect(dialog()!.querySelector("textarea")).toBeNull();
  });

  it("replaces only the changed part and keeps the earlier wording", () => {
    open([{ type: "paragraph", content: [text("Važna", "bold"), text(" izmišljena rečenica.")] }], 3);
    expect(document.querySelector("textarea")!.value).toBe("Važna izmišljena rečenica.");
    write("Važna druga rečenica.");
    press("Zamijeni odlomak");
    const paragraph = editor!.state.doc.firstChild!;
    expect(paragraph.textContent).toBe("Važna druga rečenica.");
    expect(paragraph.firstChild!.text).toBe("Važna");
    expect(paragraph.firstChild!.marks.map((mark) => mark.type.name)).toEqual(["bold"]);
    expect(kept()).toContain("Važna izmišljena rečenica.");
    expect(closed).toBe(true);
  });

  it("leaves the text alone when the changed part holds a footnote", () => {
    open([{ type: "paragraph", content: [text("Prvi dio"), { type: "footnote", attrs: { text: "Ogledna bilješka" } }, text(" i drugi dio")] }], 3);
    const before = editor!.state.doc;
    write("Sasvim novo");
    press("Zamijeni odlomak");
    expect(dialog()!.textContent).toContain("Taj dio promijeni izravno u radu.");
    expect(editor!.state.doc.eq(before)).toBe(true);
    expect(kept()).toBe("");
  });

  it("does not replace a paragraph that changed under the window, nor with an empty text", () => {
    open([{ type: "paragraph", content: [text("Izmišljena rečenica.")] }], 3);
    write(" ");
    press("Zamijeni odlomak");
    expect(dialog()!.textContent).toContain("Upiši drugu varijantu.");
    act(() => { editor!.commands.insertContentAt(1, "Nova "); });
    write("Druga rečenica.");
    press("Zamijeni odlomak");
    expect(dialog()!.textContent).toContain("Odlomak se u međuvremenu promijenio.");
    expect(editor!.state.doc.textContent).toBe("Nova Izmišljena rečenica.");
  });

  it("puts the question to the mentor on the paragraph, with nothing sent", () => {
    open([{ type: "paragraph", content: [text("Izmišljena rečenica.")] }], 3);
    write("Druga rečenica.");
    press("Pitaj mentora o varijanti");
    expect(takeAskedComment()).toBe("Što mislite o ovoj varijanti odlomka?\n\nDruga rečenica.");
    const { from, to } = editor!.state.selection;
    expect(editor!.state.doc.textBetween(from, to)).toBe("Izmišljena rečenica.");
    expect(closed).toBe(true);
  });
});
