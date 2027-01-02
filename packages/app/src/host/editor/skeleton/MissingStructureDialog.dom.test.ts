// @vitest-environment jsdom
// ED-PARITET-STUDENT: "Struktura rada" lists every section, locks those the work has and adds only the picked ones.
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV3 } from "../../../../../editor-core/src/editor/schema";
import { profileById } from "../../../../test-fakes/example-profiles";
import { MissingStructureDialog, missingStructureHr as t } from "./MissingStructureDialog";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
let root: Root | null = null;
let editor: Editor | null = null;
afterEach(() => { act(() => root?.unmount()); editor?.destroy(); document.body.innerHTML = ""; root = null; editor = null; });

const heading = (level: number, text: string) => ({ type: "heading", attrs: { level }, content: [{ type: "text", text }] });
async function open(onClose = () => undefined, onDone: (n: number) => void = () => undefined) {
  editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(),
    content: { type: "doc", content: [heading(1, "Naslov"), heading(2, "Uvod"), { type: "paragraph", content: [{ type: "text", text: "Moj tekst." }] }] } });
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(h(MissingStructureDialog, { editor: editor!, profile: profileById("df-diplomski"), onClose, onDone })); });
}
const row = (title: string) => [...document.querySelectorAll("label")].find((l) => l.querySelector("span")!.firstChild!.textContent === title)!;
const box = (title: string) => row(title).querySelector("input")!;
const button = (text: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === text) as HTMLButtonElement;

describe("MissingStructureDialog", () => {
  it("shows a section the work has as present and locked, the others picked", async () => {
    await open();
    expect(row("Uvod").textContent).toContain(t.present);
    expect(box("Uvod").disabled).toBe(true);
    expect(box("Uvod").checked).toBe(false);
    expect(box("Literatura").disabled).toBe(false);
    expect(box("Literatura").checked).toBe(true);
  });
  it("adds only the picked sections and keeps the text", async () => {
    const onClose = vi.fn(); const onDone = vi.fn();
    await open(onClose, onDone);
    for (const input of document.querySelectorAll<HTMLInputElement>("label input:checked")) if (input !== box("Literatura")) await act(async () => { input.click(); });
    await act(async () => { button(t.save).click(); });
    const titles: string[] = [];
    editor!.state.doc.forEach((node) => { if (node.type.name === "heading") titles.push(node.textContent); });
    expect(titles).toEqual(["Naslov", "Uvod", "Literatura"]);
    expect(editor!.state.doc.textContent).toContain("Moj tekst.");
    expect(onDone).toHaveBeenCalledWith(1);
    expect(onClose).toHaveBeenCalledOnce();
  });
  it("cannot add when nothing is picked", async () => {
    await open();
    for (const input of document.querySelectorAll<HTMLInputElement>("label input:checked")) await act(async () => { input.click(); });
    expect(button(t.save).disabled).toBe(true);
  });
});
