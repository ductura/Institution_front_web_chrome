// @vitest-environment jsdom
// ED-PROTO-IZVORI: the sources card opens as the prototype (right.js vSrc): search, "+ Izvor", "Uvezi", the scope switch.
// Every source and name here is invented.
import { Editor } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi, beforeAll } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";
import { preloadLazyParts } from "../../lazy-part";

// The windows below are loaded apart from the editor; here they are drawn at once.
beforeAll(preloadLazyParts);

let current: Editor | null = null;
vi.mock("@/components/editor/LocalDocument", () => ({ useLocalEditor: () => current, useLocalIsolatedEditIfAny: () => null, useLocalSignedOut: () => false, useLocalDocumentId: () => "d" }));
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
  return host;
}
const button = (host: HTMLElement, name: string) =>
  [...host.querySelectorAll("button")].find((b) => b.textContent === name)!;


describe("the sources card as the prototype draws it", () => {
  it("has the search with the number of sources, after + Izvor and before the scope switch, the list and its own rows", async () => {
    const host = await mount();
    // The shared search field carries its own clear button; it belongs to the field, not to the card's order.
    const order = [...host.querySelectorAll("input[type=search], button:not([aria-label='Obriši upit'])")].map((e) => (e.tagName === "INPUT" ? "search" : e.textContent));
    // ED-OGL-5: the sample's order, the title row's plus button (no text), Novi izvor, then the search and the scope switch; Uredi izvore
    // (uredjivac-paneli) stands under the list.
    expect(order.slice(0, 5)).toEqual(["", "Novi izvor", "search", "Ovo poglavlje", "Cijeli rad"]);
    expect(order.at(-1)).toBe("Uvezi izvore");
    expect(host.querySelector("h3")?.textContent).toBe("Izvori");
    expect(host.querySelector("input[type=search]")?.getAttribute("aria-label")).toBe("Traži među izvorima (1)");
    expect(host.textContent).not.toContain("Obvezna literatura kolegija");
  });

  it("lists all sources when the scope is the whole work, and opens the import form from Uvezi", async () => {
    const host = await mount();
    await act(async () => { button(host, "Cijeli rad").click(); });
    expect(host.textContent).toContain("Nije citirano (1)");
    await act(async () => { button(host, "Uvezi izvore").click(); });
    expect(document.querySelector("dialog[open]")?.textContent).toContain("Zapisi izvora");
  });

  it("adds a source without a place from Novi izvor (the quick source dialog opens)", async () => {
    const host = await mount();
    await act(async () => { button(host, "Novi izvor").click(); });
    expect(document.querySelector("dialog[open]")?.textContent).toContain("Novi izvor");
  });
});
