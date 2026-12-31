// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { Plugin, type Transaction } from "@tiptap/pm/state";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { BareEditorProvider } from "@/components/editor/LocalDocument";
import { originOfChange } from "@/components/editor/origin/origin-tracker";
import { NO_OBSERVATION, sourceOfChange } from "@/editor";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { DeclarationHost } from "./DeclarationEntry";
import { modelDeclarationHr as t } from "./model-declaration.messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

let editor: Editor;
let root: Root;
const button = (text: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.includes(text))!;
const click = (label: string) => act(() => { button(label).click(); });
const render = (assignmentId = "one", readOnly = false) => act(() => {
  root.render(<BareEditorProvider editor={editor}>
    <DeclarationHost assignmentId={assignmentId} base="" readOnly={readOnly} />
  </BareEditorProvider>);
});

function mount(version = 5) {
  editor = new Editor({
    element: document.body.appendChild(document.createElement("div")),
    extensions: version === 5 ? createEditorExtensionsV5() : createEditorExtensionsV4(),
    enableCoreExtensions: V4_CORE_EXTENSIONS,
    content: { type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "00000000-0000-4000-8000-000000000001" },
      content: [{ type: "text", text: "Ogledni rad." }] }] },
  });
  editor.commands.setTextSelection({ from: 2, to: 7 });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  render();
}

function fill() {
  click(t.title);
  expect(button(t.confirm).disabled).toBe(true);
  const fields = document.querySelectorAll("dialog input, dialog textarea");
  expect(fields).toHaveLength(3);
  const answers = ["SCIA", "Provjera grede", "Odabrao sam\nraspon <5 m>."];
  fields.forEach((field, i) => act(() => {
    const prototype = field instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(field, answers[i]);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }));
  expect(button(t.confirm).disabled).toBe(false);
}

afterEach(() => {
  act(() => root.unmount());
  editor.destroy();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

it.each([4, 5])("appends the exact preview as ordinary text in v%s and undoes it separately", (version) => {
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  mount(version);
  const before = editor.state.doc;
  const selection = editor.state.selection.toJSON();
  const changes: Transaction[] = [];
  editor.on("transaction", ({ transaction }) => { if (transaction.docChanged) changes.push(transaction); });
  fill();
  const text = document.querySelector("dialog section p")!.textContent;
  expect(text).toBe("Program za modeliranje: SCIA. Namjena: Provjera grede. Moje odluke: Odabrao sam raspon <5 m>.");
  expect(editor.state.doc).toBe(before);
  click(t.confirm);
  expect(document.querySelector("dialog")).toBeNull();
  expect(editor.state.doc.firstChild?.eq(before.firstChild!)).toBe(true);
  expect(editor.state.doc.lastChild?.type.name).toBe("paragraph");
  expect(editor.state.doc.lastChild?.textContent).toBe(text);
  expect(editor.state.doc.lastChild?.attrs.nodeId).toBeTruthy();
  expect(editor.state.selection.toJSON()).toEqual(selection);
  expect(changes).toHaveLength(1);
  const source = sourceOfChange(changes, NO_OBSERVATION);
  expect(source).toBe("unattributed");
  expect(originOfChange(changes, source)).toBe("unknown_input");
  expect(send).not.toHaveBeenCalled();
  expect(document.body.textContent).toContain(t.added);
  act(() => { expect(editor.commands.undo()).toBe(true); });
  expect(document.body.textContent).not.toContain(t.added);
  expect(editor.state.doc.eq(before)).toBe(true);
  expect(editor.state.selection.toJSON()).toEqual(selection);
});

it("keeps a refused preview, rechecks permissions and drops the fields on a different work", () => {
  mount();
  const before = editor.state.doc;
  fill();
  editor.setEditable(false);
  click(t.confirm);
  expect(document.querySelector("dialog [role=alert]")?.textContent).toBe(t.refused);
  editor.setEditable(true);
  editor.registerPlugin(new Plugin({ filterTransaction: (tr) => !tr.docChanged }));
  click(t.confirm);
  expect(document.querySelector<HTMLInputElement>("dialog input")?.value).toBe("SCIA");
  expect(editor.state.doc).toBe(before);
  render("two");
  expect(document.querySelector("dialog")).toBeNull();
  click(t.title);
  expect(document.querySelector<HTMLInputElement>("dialog input")!.value).toBe("");
  click(t.cancel);
  render("two", true);
  expect(button(t.title)).toBeUndefined();
  expect(editor.state.doc).toBe(before);
});
