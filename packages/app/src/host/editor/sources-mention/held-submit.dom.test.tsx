// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { createEditorExtensionsV2 } from "@/editor";
import { sourcesMentionHr as t } from "./messages.hr";

let editor: Editor;
const ID = "00000000-0000-4000-8000-000000000002";
const draft = { type: "book", title: "Ogledni vrt", year: 2026, place: "Grad", publisher: "Nakladnik",
  authors: [{ kind: "organization", name: "Ogledni institut" }] };
vi.mock("@/components/editor/LocalDocument", () => ({ useLocalEditor: () => editor, useLocalSignedOut: () => false }));
vi.mock("@/components/editor/sources/quick-source/QuickSource", () => ({
  QuickSource: ({ onSubmit }: { onSubmit: (data: typeof draft) => void }) =>
    <><input aria-label="upisano" /><button onClick={() => onSubmit(draft)}>Spremi unos</button></>,
}));
// A held editor: the panels stay as they were, while each action still asks editor.isEditable.
vi.mock("@/components/editor/isolated-edit", async (original) => ({ ...await original<object>(), editableOrHeld: () => true }));
const { LiteratureList } = await import("./LiteratureList");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function mounted(run: (host: HTMLElement, click: (label: string) => Promise<void>) => Promise<void>) {
  editor = new Editor({ extensions: createEditorExtensionsV2(), content: { type: "doc", attrs: { sources: [{ id: ID, ...draft }] },
    content: [{ type: "paragraph", attrs: { nodeId: crypto.randomUUID() }, content: [{ type: "text", text: "Prvo [izvor] pa kraj." }] }] } });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const { showModal, close } = HTMLDialogElement.prototype;
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
  const click = async (label: string) => {
    const button = [...host.querySelectorAll("button")].find((b) => b.textContent === label);
    expect(button, label).toBeDefined();
    await act(async () => button!.click());
  };
  try {
    await act(async () => root.render(<LiteratureList />));
    await click("Cijeli rad");
    await run(host, click);
  } finally {
    act(() => root.unmount());
    HTMLDialogElement.prototype.showModal = showModal;
    HTMLDialogElement.prototype.close = close;
    host.remove();
    editor.destroy();
  }
}
const sources = () => editor.state.doc.attrs.sources as { title: string }[];
const alert = (host: HTMLElement) => host.querySelector("dialog[open] [role=alert]")?.textContent;

it("keeps \"Uredi izvor\" open with the typed text while the editor does not take the change", () => mounted(async (host, click) => {
  await click("Detalji");
  const title = [...host.querySelectorAll<HTMLInputElement>("dialog[open] input")].find((i) => i.value === draft.title)!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(title, "Novi naslov");
    title.dispatchEvent(new Event("input", { bubbles: true }));
  });
  editor.setEditable(false, false);
  await act(async () => title.form!.requestSubmit());
  expect(alert(host)).toBe(t.editFailed);
  expect(title.isConnected && title.value).toBe("Novi naslov");
  editor.setEditable(true, false);
  await act(async () => title.form!.requestSubmit());
  expect(host.querySelector("dialog[open]")).toBeNull();
  expect(sources()[0]?.title).toBe("Novi naslov");
}));

it("keeps \"Dodaj\" at a place open until the source is in the work", () => mounted(async (host, click) => {
  await click(t.add);
  const typed = host.querySelector<HTMLInputElement>("[aria-label=upisano]")!;
  typed.value = "Upisano";
  editor.setEditable(false, false);
  await click("Spremi unos");
  expect(alert(host)).toBe(t.addFailed);
  expect(typed.isConnected && typed.value).toBe("Upisano");
  expect(sources()).toHaveLength(1);
  editor.setEditable(true, false);
  await click("Spremi unos");
  expect(host.querySelector("dialog[open]")).toBeNull();
  expect(sources()).toHaveLength(2);
}));
