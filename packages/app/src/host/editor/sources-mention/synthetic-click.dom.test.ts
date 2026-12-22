// @vitest-environment jsdom
// WEB-F4-EDI-R15: the source buttons answer a click that scripts or assistive technology send (`isTrusted` false).
// The old `isTrusted`-only guard dropped such a click without a word. Every source and name here is invented.
import { Editor } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";

let current: Editor | null = null;
vi.mock("@/components/editor/LocalDocument", () => ({ useLocalEditor: () => current, useLocalSignedOut: () => false }));
vi.mock("./RequiredLiterature", () => ({ RequiredLiterature: () => null }));
const { LiteratureList } = await import("./LiteratureList");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

const ID = "00000000-0000-4000-8000-00000000c0a1";
const book = { id: ID, type: "book", title: "Ogledni vrt", year: 2026, place: "Ogledni grad", publisher: "Ogledni nakladnik",
  authors: [{ kind: "organization", name: "Ogledni institut" }] };

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; current?.destroy(); current = null; document.body.innerHTML = ""; });

async function mount() {
  current = new Editor({ extensions: createEditorExtensionsV2(), content: { type: "doc", attrs: { sources: [book] }, content: [{
    type: "paragraph", attrs: { nodeId: "00000000-0000-4000-8000-000000000001" }, content: [{ type: "text", text: "Tekst bez navoda." }] }] } });
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(createElement(LiteratureList)); });
  // The row's own actions are in the "Detalji" window, as the sample's srcDetails.
  await act(async () => { host.querySelector<HTMLButtonElement>("[data-literature-entry] button[aria-haspopup=dialog]")!.click(); });
  return host;
}
const button = (host: HTMLElement, name: string) =>
  [...host.querySelectorAll("button")].find((b) => b.textContent === name)!;

describe("source buttons without the isTrusted guard", () => {
  it("removes a source on a synthetic click", async () => {
    const host = await mount();
    const click = vi.fn();
    const remove = button(host, "Ukloni");
    remove.addEventListener("click", (e) => click(e.isTrusted));
    await act(async () => { remove.click(); });
    expect(click).toHaveBeenCalledWith(false);
    expect((current!.state.doc.attrs.sources as unknown[]).length).toBe(0);
    expect(host.querySelector('[role="status"]')?.textContent).toBe("Izvor je obrisan.");
  });

  it("opens the edit dialog on a synthetic click", async () => {
    const host = await mount();
    await act(async () => { button(host, "Uredi").click(); });
    expect(document.querySelector("dialog[open]")).not.toBeNull();
  });

  // The details window closes when one of its actions is used; the edit window then stands alone.
  it("closes the details window when an action is used", async () => {
    const host = await mount();
    expect(host.querySelector("dialog[open] h2")?.textContent).toBe("Detalji");
    await act(async () => { button(host, "Uredi").click(); });
    expect([...host.querySelectorAll("dialog[open] h2")].some((h) => h.textContent === "Detalji")).toBe(false);
  });

  // "Umetni navod" of a card opens the pick list (sample `citation()`) and only for a real click; jsdom cannot send one, so the
  // guard is what is checked here, and the window itself is CiteWindow (CiteDialog.test.ts, citation-labels.test.ts).
  it("keeps the pick list of Umetni navod closed and writes nothing on a script's click", async () => {
    const host = await mount();
    await act(async () => { host.querySelector<HTMLButtonElement>("[data-literature-entry] button[aria-label^='Umetni navod']")!.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    // A script's click writes nothing (contract on #866): the list stays closed.
    expect([...host.querySelectorAll("dialog[open] h2")].some((h) => h.textContent === "Umetni navod")).toBe(false);
    expect(JSON.stringify(current!.getJSON())).not.toContain('"citation"');
  });
});
