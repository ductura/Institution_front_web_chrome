// @vitest-environment jsdom
// ED-CIJELI (C-04): the paste import goes in only after the declaration, at the end, carrying the `imported` mark;
// a read-only work does not open the dialog at all.
import { Editor } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV3, createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { requestImportText } from "./import-text-request";

let current: Editor | null = null;
vi.mock("@/components/editor/LocalDocument", () => ({ useLocalEditor: () => current, useLocalIsolatedEditIfAny: () => ({ run: async () => ({ kind: "unchanged", before: { revision: 1 } }) }), useLocalUnconfirmed: () => ({ unconfirmed: false, now: () => false, edits: () => 0 }) }));
const point = vi.hoisted(() => ({ save: vi.fn(async (): Promise<unknown> => ({ kind: "saved", revision: 1 })) }));
vi.mock("@/client/time-machine", () => ({ postTimeMachineCheckpoint: point.save }));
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

async function render(editable: boolean, withImported = true) {
  const element = document.createElement("div");
  document.body.append(element);
  current = new Editor({
    element, editable, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: withImported ? createEditorExtensionsV4() : createEditorExtensionsV3(),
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
    const submit = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Umetni tekst"))!;
    await act(async () => { submit.click(); });
    expect(current!.getText()).not.toContain("Prvi odlomak");
    const box = document.querySelector<HTMLInputElement>("input[type=checkbox]")!;
    await act(async () => { box.click(); });
    await act(async () => { submit.click(); });
    expect(current!.getText()).toContain("Drugi odlomak.");
    expect(JSON.stringify(current!.getJSON())).toContain('"type":"imported"');
    expect(toasts[0]).toContain("4");
  });

  it("inserts nothing when the earlier state could not be kept, and says why (R-139)", async () => {
    await render(true);
    requestImportText();
    await act(async () => {});
    const area = document.querySelector("textarea")!;
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, "Prvi odlomak."); area.dispatchEvent(new Event("input", { bubbles: true })); });
    await act(async () => { document.querySelector<HTMLInputElement>("input[type=checkbox]")!.click(); });
    point.save.mockResolvedValueOnce({ kind: "unavailable" });
    await act(async () => { [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Umetni tekst"))!.click(); });
    expect(current!.getText()).toBe("Moj tekst.");
    expect(document.querySelector("dialog")!.textContent).toContain("Nismo uspjeli sačuvati stanje prije uvoza");
  });

  it("keeps the original and the pending input when another tab has saved a newer revision", async () => {
    await render(true);
    requestImportText();
    await act(async () => {});
    const area = document.querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, "Ljetni se plodovi beru ranije.");
      area.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => { document.querySelector<HTMLInputElement>("input[type=checkbox]")!.click(); });
    point.save.mockResolvedValueOnce({ kind: "saved", revision: 2 });
    await act(async () => { [...document.querySelectorAll("button")].find(b => b.textContent?.includes("Umetni tekst"))!.click(); });
    expect(current!.getText()).toBe("Moj tekst.");
    expect(document.querySelector("textarea")?.value).toBe("Ljetni se plodovi beru ranije.");
    expect(document.querySelector("dialog")!.textContent).toContain("Rad se promijenio");
    expect(toasts).toEqual([]);
  });

  it("does not paste or announce success after editing ends while saving the checkpoint", async () => {
    await render(true);
    requestImportText();
    await act(async () => {});
    const area = document.querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, "Primjer.");
      area.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => { document.querySelector<HTMLInputElement>("input[type=checkbox]")!.click(); });
    let release!: (answer: unknown) => void;
    point.save.mockReturnValueOnce(new Promise(resolve => { release = resolve; }));
    await act(async () => { [...document.querySelectorAll("button")].find(b => b.textContent?.includes("Umetni tekst"))!.click(); });
    expect(area.disabled).toBe(true);
    current!.setEditable(false);
    await act(async () => release({ kind: "saved", revision: 1 }));
    expect(current!.getText()).toBe("Moj tekst.");
    expect(toasts).toEqual([]);
  });

  it("does not open for a work that cannot be edited", async () => {
    await render(false);
    expect(requestImportText()).toBe(false);
    await act(async () => {});
    expect(document.querySelector("textarea")).toBeNull();
  });

  it("does not open for a work whose schema has no imported mark (v1-v3)", async () => {
    await render(true, false);
    expect(current!.schema.marks.imported).toBeUndefined();
    expect(requestImportText()).toBe(false);
    await act(async () => {});
    expect(document.querySelector("textarea")).toBeNull();
  });

  it("keeps the dialog open with an error when the insertion fails", async () => {
    await render(true);
    expect(requestImportText()).toBe(true);
    await act(async () => {});
    const run = vi.fn(() => false);
    vi.spyOn(current!, "chain").mockImplementation((() => {
      const chain = { focus: () => chain, insertContent: () => chain, insertContentAt: () => chain, command: () => chain, run };
      return chain;
    }) as never);
    const area = document.querySelector("textarea")!;
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
    await act(async () => { setter.call(area, "Prvi odlomak."); area.dispatchEvent(new Event("input", { bubbles: true })); });
    await act(async () => { document.querySelector<HTMLInputElement>("input[type=checkbox]")!.click(); });
    const submit = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Umetni tekst"))!;
    await act(async () => { submit.click(); });
    expect(run).toHaveBeenCalledOnce();
    expect(document.querySelector("textarea")).not.toBeNull();
    expect(document.querySelector("[role=alert]")!.textContent).toContain("nije umetnut");
    expect(toasts).toEqual([]);
  });});
