// @vitest-environment jsdom
// The skica list and editor: local only (no fetch), delete asks first, no Mentor and no predaja in the editor.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SkicaEditor } from "./SkicaEditor";
import { SkicaList } from "./SkicaList";
import { memoryStorage, SkicaStore } from "./store.ts";
import { skicaText as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined;
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; vi.restoreAllMocks(); });

// jsdom has no modal dialog: open and close by the attribute.
HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

function mount(node: ReturnType<typeof h>) {
  const host = document.createElement("main");
  document.body.append(host);
  root = createRoot(host);
  act(() => { root?.render(node); });
  return host;
}
const fresh = () => new SkicaStore(memoryStorage(), "a".repeat(64));

describe("skica list", () => {
  it("creates, lists with title and time, and deletes only after confirmation", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const store = fresh();
    store.create(1_700_000_000_000, "Moja skica");
    const opened: string[] = [];
    const host = mount(h(SkicaList, { store, base: "/aplikacija", onOpen: (href: string) => opened.push(href) }));
    expect(host.textContent).toContain("Moja skica");
    expect(host.textContent).toContain("Zadnja izmjena");
    const buttons = () => Array.from(host.querySelectorAll("button"));
    act(() => { buttons().find((b) => b.textContent === t.newWork)!.click(); });
    expect(opened[0]).toMatch(/^\/aplikacija\/student\/skica\//);
    expect(store.list()).toHaveLength(2);
    act(() => { host.querySelector<HTMLButtonElement>(`button[aria-label="${t.removeName("Moja skica")}"]`)!.click(); });
    expect(store.list()).toHaveLength(2);
    expect(document.body.textContent).toContain(t.confirmTitle);
    act(() => { Array.from(document.querySelectorAll("button")).find((b) => b.textContent === t.cancel)!.click(); });
    expect(store.list()).toHaveLength(2);
    act(() => { host.querySelector<HTMLButtonElement>(`button[aria-label="${t.removeName("Moja skica")}"]`)!.click(); });
    act(() => { Array.from(document.querySelectorAll("button")).find((b) => b.textContent === t.confirmYes)!.click(); });
    expect(store.list().map((m) => m.title)).not.toContain("Moja skica");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("skica editor", () => {
  it("opens a skica with no Mentor, no predaja and no request", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const store = fresh();
    const meta = store.create(1);
    const host = mount(h(SkicaEditor, { store, id: meta.id, base: "/aplikacija" }));
    expect(host.querySelector('[role="textbox"]')).not.toBeNull();
    expect(host.textContent).toContain(t.localNote);
    expect(host.textContent?.toLowerCase()).not.toMatch(/mentor|predaj/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("records typing and deleting from a transaction, with the deletion described only", async () => {
    const { Editor } = await import("@tiptap/core");
    const { createEditorExtensionsV4 } = await import("../../../../../editor-core/src/editor/schema.ts");
    const { changesOf } = await import("./SkicaEditor");
    const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV4(), content: "<p>Ogledni tekst</p>" });
    let seen: ReturnType<typeof changesOf> = [];
    editor.on("transaction", ({ transaction }) => { if (transaction.docChanged) seen = changesOf(transaction); });
    editor.commands.setTextSelection({ from: 1, to: 8 });
    editor.commands.deleteSelection();
    expect(seen).toEqual([{ kind: "delete", at: 1, deleted: "Ogledni" }]);
    editor.commands.insertContentAt(1, "Novi");
    expect(seen).toEqual([{ kind: "insert", at: 1, text: "Novi" }]);
    editor.destroy();
  });

  it("says so when the skica is not on this device", () => {
    const host = mount(h(SkicaEditor, { store: fresh(), id: "nema", base: "/aplikacija" }));
    expect(host.textContent).toContain(t.notFound);
  });
});
