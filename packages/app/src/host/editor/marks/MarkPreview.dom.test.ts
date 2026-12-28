// @vitest-environment jsdom
// ED-POB-02: a footnote and a link say what they hold on hover, without a click. Invented text.
import { Editor } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { NodeSelection } from "@tiptap/pm/state";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV4 } from "@/editor";

import { TIP_DELAY_MS } from "../toolbar/tool-tip";
import { LONG_PRESS_MS, MarkPreview } from "./MarkPreview";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const cleanups: (() => void)[] = [];
afterEach(() => { cleanups.splice(0).forEach((done) => done()); vi.useRealTimers(); });

function mount() {
  const element = document.body.appendChild(document.createElement("div"));
  const host = document.body.appendChild(document.createElement("div"));
  const editor = new Editor({ element, extensions: createEditorExtensionsV4(), content: { type: "doc", content: [
    { type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc2" }, content: [
      { type: "text", text: "Tvrdnja" }, { type: "footnote", attrs: { text: "Ogledna bilješka o čvrstoći, žici i đačkim šljivama." } },
      { type: "text", text: " poveznica", marks: [{ type: "link", attrs: { href: "https://example.org/ogled" } }] },
    ] }] } });
  const root = createRoot(host);
  act(() => root.render(createElement(MarkPreview, { editor })));
  cleanups.push(() => { act(() => root.unmount()); editor.destroy(); element.remove(); host.remove(); });
  const card = () => host.querySelector('[role="tooltip"]')?.textContent ?? null;
  const fire = (selector: string, type: string, pointerType = "mouse") => act(() => {
    const event = new MouseEvent(type, { bubbles: true });
    Object.defineProperty(event, "pointerType", { value: pointerType });
    editor.view.dom.querySelector(selector)!.dispatchEvent(event);
    vi.advanceTimersByTime(TIP_DELAY_MS);
  });
  return { card, fire, editor };
}

describe("the preview of a mark", () => {
  it("shows a footnote's text and a link's address on hover, and goes on leaving or pressing", () => {
    vi.useFakeTimers();
    const { card, fire } = mount();
    fire("[data-footnote]", "pointerover");
    expect(card()).toBe("Ogledna bilješka o čvrstoći, žici i đačkim šljivama.");
    fire("[data-footnote]", "pointerout");
    expect(card()).toBeNull();
    fire("a[href]", "pointerover");
    expect(card()).toBe("https://example.org/ogled");
    fire("a[href]", "pointerdown");
    expect(card()).toBeNull();
  });

  it("shows the card after a long press and keeps the click that follows from the mark", () => {
    vi.useFakeTimers();
    const { card, fire, editor } = mount();
    const clicks: string[] = [];
    editor.view.dom.addEventListener("click", () => clicks.push("click"));
    const mark = editor.view.dom.querySelector("[data-footnote]")!;
    fire("[data-footnote]", "pointerdown", "touch");
    act(() => { vi.advanceTimersByTime(LONG_PRESS_MS); vi.runOnlyPendingTimers(); });
    fire("[data-footnote]", "pointerup", "touch");
    fire("[data-footnote]", "pointerout", "touch");
    expect(card()).toBe("Ogledna bilješka o čvrstoći, žici i đačkim šljivama.");
    const menu = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    act(() => { mark.dispatchEvent(menu); });
    expect(menu.defaultPrevented).toBe(true);
    const mouse = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    act(() => { mark.dispatchEvent(mouse); });
    expect(mouse.defaultPrevented).toBe(true);
    act(() => { mark.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); });
    expect(clicks).toEqual([]);
    // A tap after it goes through.
    fire("[data-footnote]", "pointerdown", "touch");
    fire("[data-footnote]", "pointerup", "touch");
    act(() => { mark.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); });
    expect(clicks).toEqual(["click"]);
  });

  it("shows the card of an atom picked with the keyboard", () => {
    vi.useFakeTimers();
    const { card, editor } = mount();
    let pos = -1;
    editor.state.doc.descendants((node, at) => { if (node.type.name === "footnote") pos = at; });
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
      editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, pos)));
      vi.advanceTimersByTime(1);
    });
    expect(card()).toBe("Ogledna bilješka o čvrstoći, žici i đačkim šljivama.");
  });

  it("stays away from a tap", () => {
    vi.useFakeTimers();
    const { card, fire } = mount();
    fire("[data-footnote]", "pointerover", "touch");
    expect(card()).toBeNull();
  });
});
