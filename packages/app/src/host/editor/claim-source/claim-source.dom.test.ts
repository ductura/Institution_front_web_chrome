// @vitest-environment jsdom
// LM-N4-WEB: "Traži izvor" in the bubble's "Više" opens the quick source with the claim, and sends nothing on its own.
// Every text here is invented.
import { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { act, createElement, Fragment } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV3 } from "@/editor";

let current: Editor | null = null;
const sent = vi.fn();
vi.mock("@/components/editor/LocalDocument", () => ({ useLocalEditor: () => current, useLocalSignedOut: () => false }));
vi.mock("@/components/editor/sources/quick-source/server-lookup", () => ({
  createSourceLookup: () => sent, createSourceSearch: () => sent,
}));
vi.mock("../sources-mention/CitationLabels", () => ({ CitationLabels: () => null }));
vi.mock("../sources-mention/CiteDialog", () => ({ CiteDialog: () => null }));
vi.mock("@/components/editor/triggers/TriggerPopover", () => ({ TriggerPopover: () => null, requestCiteAtCaret: () => false }));
vi.mock("../import-text/ImportTextHost", () => ({ ImportTextHost: () => null }));
vi.mock("../praznine/HolesBanner", () => ({ HolesBanner: () => null }));
vi.mock("../slash-commands", () => ({ useSlashCommands: () => [] }));
const { SourcesMention } = await import("../sources-mention/SourcesMention");
const { SelectionBubble } = await import("../selection-bubble/SelectionBubbleHost");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
const rect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) }) as DOMRect;
for (const proto of [Range.prototype, Element.prototype] as { getClientRects: unknown; getBoundingClientRect: unknown }[]) {
  proto.getClientRects ??= () => [rect()] as unknown as DOMRectList;
  proto.getBoundingClientRect ??= rect;
}

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; current?.destroy(); current = null; document.body.innerHTML = ""; localStorage.clear(); });

const button = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === name)!;
const query = (name: string) => new URL([...document.querySelectorAll("a")].find((a) => a.textContent === name)!.href).searchParams.get("q");

describe("Traži izvor", () => {
  it("opens the quick source with the claim, links follow the field and nothing is sent", async () => {
    const place = document.createElement("div");
    document.body.append(place);
    current = new Editor({ element: place, extensions: createEditorExtensionsV3(), content: { type: "doc", content: [{
      type: "paragraph", attrs: { nodeId: "00000000-0000-4000-8000-000000000001" }, content: [{ type: "text", text: "Sintetična tvrdnja o vrtu." }] }] } });
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(createElement(Fragment, null,
      createElement(SourcesMention, { documentId: "00000000-0000-4000-8000-0000000000e7" }),
      createElement(SelectionBubble, { editor: current!, workId: "00000000-0000-4000-8000-0000000000e7", version: 3, delay: 0 }))); });
    await act(async () => {
      current!.view.focus();
      current!.view.dispatch(current!.state.tr.setSelection(TextSelection.create(current!.state.doc, 1, 11)));
    });
    // The bubble opens on a timer; wait for its button, a fixed pause is too short on a busy machine.
    await vi.waitFor(async () => {
      await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
      expect(button("Više")).toBeDefined();
    });
    await act(async () => { button("Više").click(); });
    await act(async () => { button("Traži izvor").click(); });

    expect(document.querySelector("dialog[open] h2")?.textContent).toBe("Traži izvor");
    const field = document.querySelector<HTMLInputElement>("dialog[open] input")!;
    expect(field.value).toBe("Sintetična");
    expect(query("CROSBI")).toBe("site:croris.hr Sintetična");

    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    await act(async () => { set.call(field, "vrt"); field.dispatchEvent(new Event("input", { bubbles: true })); });
    expect(query("Hrčak")).toBe("site:hrcak.srce.hr vrt");
    expect(sent).not.toHaveBeenCalled();
  });
});
