// @vitest-environment jsdom
// ED-CIJELI (C-04): the paste import goes in only after the declaration, at the end, carrying the `imported` mark;
// a read-only work does not open the dialog at all.
import { Editor } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { requestImportText } from "./import-text-request";

let current: Editor | null = null;
vi.mock("@/components/editor/LocalDocument", () => ({ useLocalEditor: () => current }));
const toasts: string[] = [];
vi.mock("../../student/toast/StudentToasts", () => ({ useStudentToast: () => (text: string) => { toasts.push(text); } }));
const { ImportTextHost } = await import("./ImportTextHost");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

let root: Root | null = null;
let mount: HTMLDivElement | null = null;
afterEach(() => {
  act(() => root?.unmount()); mount?.remove(); current?.destroy();
  current = null; root = null; mount = null; toasts.length = 0;
});

async function render(editable: boolean) {
  const element = document.createElement("div");
  document.body.append(element);
  current = new Editor({
    element, editable, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Moj tekst." }] }] },
  });
  mount = document.createElement("div");
  document.body.append(mount);
  root = createRoot(mount);
  await act(async () => { root!.render(createElement(ImportTextHost, { workId: "w-1" })); });
}

describe("ImportTextHost", () => {
  it("opens on request, refuses without the declaration and imports with the imported mark", async () => {
    await render(true);
    expect(requestImportText()).toBe(true);
    await act(async () => {});
    const area = document.querySelector("textarea")!;
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
    await act(async () => { setter.call(area, "Prvi odlomak.\n\nDrugi odlomak."); area.dispatchEvent(new Event("input", { bubbles: true })); });
    const submit = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Uvezi na kraj rada"))!;
    await act(async () => { submit.click(); });
    expect(current!.getText()).not.toContain("Prvi odlomak");
    const box = document.querySelector<HTMLInputElement>("input[type=checkbox]")!;
    await act(async () => { box.click(); });
    await act(async () => { submit.click(); });
    expect(current!.getText()).toContain("Drugi odlomak.");
    expect(JSON.stringify(current!.getJSON())).toContain('"type":"imported"');
    expect(toasts[0]).toContain("4");
  });

  it("does not open for a work that cannot be edited", async () => {
    await render(false);
    expect(requestImportText()).toBe(false);
    await act(async () => {});
    expect(document.querySelector("textarea")).toBeNull();
  });
});
