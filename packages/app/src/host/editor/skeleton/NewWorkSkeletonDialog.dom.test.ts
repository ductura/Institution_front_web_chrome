// @vitest-environment jsdom
// WEB-KOSTUR-RADA: nothing is inserted before the confirmation; a changed work refuses it.
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV3 } from "../../../../../editor-core/src/editor/schema";
import { profileById } from "../../../../test-fakes/example-profiles";
import { NewWorkSkeletonDialog } from "./NewWorkSkeletonDialog";

const api = vi.fn();
vi.mock("@/client/api", () => ({ createApi: () => api }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
let root: Root | null = null;
let editor: Editor | null = null;
afterEach(() => { act(() => root?.unmount()); editor?.destroy(); document.body.innerHTML = ""; root = null; editor = null; });

async function open(onClose = () => undefined, onDone = () => undefined, assignmentId?: string) {
  editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(), content: { type: "doc", content: [{ type: "paragraph" }] } });
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(h(NewWorkSkeletonDialog, { editor: editor!, profile: profileById("df-diplomski"), assignmentId, onClose, onDone })); });
}
const button = (text: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === text) as HTMLButtonElement;

describe("NewWorkSkeletonDialog", () => {
  it("lists the parts and inserts nothing until confirmed", async () => {
    await open();
    expect(document.body.textContent).toContain("Sažetak");
    expect(document.body.textContent).toContain("Izjava");
    expect(editor!.state.doc.childCount).toBe(1);
  });
  it("puts each criterion of the rubric into a chapter as a bracketed question", async () => {
    api.mockResolvedValue({ ok: true, status: 200, body: { version: 1, criteria: ["Jasnoća pitanja", "Argumentacija", "Izvori"].map((title, i) => ({ id: `c${i}`, title, levels: [] })) } });
    await open(undefined, undefined, "zadatak-1");
    expect(document.body.textContent).toContain("Jasnoća pitanja");
    await act(async () => { button("Umetni kostur").click(); });
    const blocks: string[] = [];
    editor!.state.doc.forEach((node) => blocks.push(node.textContent));
    const questions = blocks.filter((text) => text.startsWith("[Pitanje iz rubrike"));
    expect(questions).toHaveLength(3);
    for (const title of ["Jasnoća pitanja", "Argumentacija", "Izvori"]) expect(questions.some((q) => q.includes(`„${title}”`))).toBe(true);
    expect(blocks.indexOf(questions[0]!)).toBeGreaterThan(blocks.indexOf("Uvod"));
    expect(blocks.indexOf(questions[2]!)).toBeLessThan(blocks.lastIndexOf("Zaključak"));
  });
  it("waits for the rubric before it can insert", async () => {
    api.mockReturnValue(new Promise(() => undefined));
    await open(undefined, undefined, "zadatak-1");
    expect(button("Umetni kostur").disabled).toBe(true);
  });
  it("says when the criteria cannot be read, and still inserts", async () => {
    api.mockRejectedValue(new Error("offline"));
    const onDone = vi.fn();
    await open(undefined, onDone, "zadatak-1");
    expect(document.body.textContent).toContain("Kriteriji zadatka trenutačno nisu dostupni.");
    await act(async () => { button("Umetni kostur").click(); });
    expect(onDone).toHaveBeenCalledOnce();
  });
  it("inserts on confirm and reports done", async () => {
    const onClose = vi.fn(); const onDone = vi.fn();
    await open(onClose, onDone);
    await act(async () => { button("Umetni kostur").click(); });
    expect(editor!.state.doc.childCount).toBeGreaterThan(10);
    expect(onDone).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });
  it("inserts the technical report when that template is chosen", async () => {
    await open();
    await act(async () => { document.querySelector<HTMLInputElement>('input[value="technical"]')!.click(); });
    expect(document.body.textContent).toContain("Ograničenja");
    expect(document.body.textContent).not.toContain("Profil:");
    await act(async () => { button("Umetni kostur").click(); });
    expect(editor!.state.doc.textContent).toContain("Ograničenja");
    expect(editor!.state.doc.textContent).not.toContain("Sažetak");
  });
  it("refuses when the work changed under the dialog", async () => {
    const onClose = vi.fn();
    await open(onClose);
    editor!.commands.insertContent("tekst");
    await act(async () => { button("Umetni kostur").click(); });
    expect(onClose).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("Kostur nije umetnut");
    expect(editor!.state.doc.textContent).toBe("tekst");
  });
});
