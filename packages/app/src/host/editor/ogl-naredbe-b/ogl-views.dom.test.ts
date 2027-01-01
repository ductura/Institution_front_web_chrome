// @vitest-environment jsdom
// ED-PARITET-STUDENT: "Smjernice za pisanje" and "Prilagodi panele" open the sample's windows. Invented text.
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, beforeAll } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";
import { requestDialog } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { promptFor } from "../assistant-chat/defense-prompts";
import { MAX_STASH, storageKey } from "../left/left-model";
import { leftHr as left } from "../left/messages.hr";
import { OglViewsHost } from "./OglViewsHost";
import { StashDialog } from "./StashDialog";
import { TextViewsDialog } from "./TextViewsDialog";
import { preloadLazyParts } from "../../lazy-part";

beforeAll(preloadLazyParts);

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

let root: Root | null = null;
let editor: Editor | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; editor?.destroy(); editor = null; document.body.replaceChildren(); });

function render(node: Parameters<Root["render"]>[0]) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(node));
  return host;
}
const heading = (text: string, id: string) => ({ type: "heading", attrs: { level: 1, nodeId: `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa${id}` }, content: [{ type: "text", text }] });

describe("Smjernice za pisanje", () => {
  it("lists every heading with its question, without a scope switch, and goes to the chosen one", () => {
    editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2(), content: { type: "doc", content: [heading("Uvod", "1"), heading("Zaključak", "2")] } });
    let closed = 0;
    const host = render(h(TextViewsDialog, { editor, view: "helpWriting", onClose: () => { closed++; } }));
    expect(host.querySelector("h2")!.textContent).toBe("Smjernice za pisanje");
    expect(host.querySelectorAll("[aria-pressed]")).toHaveLength(0);
    const rows = [...host.querySelectorAll("button")].filter((b) => b.querySelector("small"));
    expect(rows.map((r) => [r.querySelector("b")!.textContent, r.querySelector("small")!.textContent]))
      .toEqual([["Uvod", promptFor("Uvod")], ["Zaključak", promptFor("Zaključak")]]);
    act(() => rows[1]!.click());
    expect(editor.state.selection.$from.parent.textContent).toBe("Zaključak");
    expect(closed).toBe(1);
  });
});

describe("Prilagodi panele", () => {
  it("opens on request, also when no text is open", () => {
    render(h(OglViewsHost, { workId: "w" }));
    expect(document.querySelector("dialog")).toBeNull();
    act(() => { expect(requestDialog("panels")).toBe(true); });
    expect(document.querySelector("dialog h2")!.textContent).toBe("Prilagodi panele");
  });
});

describe("Osobni isječak", () => {
  const snippet = () => {
    editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2(), content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Ogledna rečenica." }] }] } });
    const before = editor.state.doc;
    let closed = 0;
    const host = render(h(StashDialog, { editor, workId: "stash-w", onClose: () => { closed++; } }));
    const button = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === name)!;
    return { before, host, button, closed: () => closed, kept: () => Object.values({ ...localStorage }).join() };
  };
  afterEach(() => localStorage.clear());

  it("keeps a snippet written in another tab while the dialog was open", () => {
    const { button, closed } = snippet();
    const key = storageKey("stash", "stash-w");
    const previous = { id: "other", text: "Drugi isječak", at: "t" };
    localStorage.setItem(key, JSON.stringify([previous]));
    act(() => button("Potvrdi").click());
    expect(JSON.parse(localStorage.getItem(key)!)).toEqual([
      expect.objectContaining({ text: "Ogledna rečenica." }), previous,
    ]);
    expect(closed()).toBe(1);
  });

  it("keeps the paragraph at the cursor among the work's snippets and leaves the text in the work", () => {
    const { before, host, button, closed, kept } = snippet();
    expect(host.querySelector("h2")!.textContent).toBe("Osobni isječak");
    expect(host.querySelector("textarea")!.value).toBe("Ogledna rečenica.");
    act(() => button("Potvrdi").click());
    expect(kept()).toContain("Ogledna rečenica.");
    expect(editor!.state.doc.eq(before)).toBe(true);
    expect(closed()).toBe(1);
  });

  it("asks for the text when the field is empty and keeps nothing", () => {
    const { host, button, closed, kept } = snippet();
    const field = host.querySelector("textarea")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, "  ");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => button("Potvrdi").click());
    expect(host.textContent).toContain("Dodaj tekst isječka.");
    expect(kept()).toBe("");
    expect(closed()).toBe(0);
  });

  // One above the limit is what the undo of "Vrati" may leave on a list filled up since.
  it.each([MAX_STASH, MAX_STASH + 1])("with %i snippets says the list is full and evicts none", (count) => {
    const saved = JSON.stringify(Array.from({ length: count }, (_, i) => ({ id: String(i), text: `Isječak ${i}`, at: "t" })));
    localStorage.setItem(storageKey("stash", "stash-w"), saved);
    const { host, button, closed } = snippet();
    act(() => button("Potvrdi").click());
    expect(localStorage.getItem(storageKey("stash", "stash-w"))).toBe(saved);
    expect(host.textContent).toContain(left.stash.full);
    expect(host.querySelector("textarea")!.value).toBe("Ogledna rečenica.");
    expect(closed()).toBe(0);
  });
});
