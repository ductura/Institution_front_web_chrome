// @vitest-environment jsdom
import { act, createElement, useRef } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { useReviewWheel } from "./use-review-wheel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("keeps Croatian combining marks and cancels a pending action on a pinch outside the text", () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const open = vi.fn();
  const word = "c\u030citanje";
  function Reader() {
    const ref = useRef<HTMLDivElement>(null);
    useReviewWheel(ref, true, open);
    return createElement("div", { ref }, createElement("p", { "data-node-id": "p1" }, "Za " + word));
  }
  const old = Object.getOwnPropertyDescriptor(Range.prototype, "getBoundingClientRect");
  Object.defineProperty(Range.prototype, "getBoundingClientRect", { configurable: true, value: () => new DOMRect(2, 4, 10, 8) });
  try {
    act(() => root.render(createElement(Reader)));
    const block = host.querySelector("p")!;
    const select = window.getSelection()!;
    const shortcut = () => block.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, altKey: true, key: "Enter" }));
    select.collapse(block.firstChild!, 7);
    shortcut();
    expect(open).toHaveBeenCalledWith({ id: "p1", word, start: 3, x: 7, y: 8 }, expect.any(Function));
    const active = open.mock.calls[0]![1] as () => boolean;
    expect(active()).toBe(true);
    document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, isPrimary: false, pointerType: "touch" }));
    expect(active()).toBe(false);
    select.selectAllChildren(block);
    shortcut();
    expect(open).toHaveBeenCalledTimes(1);
    expect(select.toString()).toBe("Za " + word);
  } finally {
    act(() => root.unmount());
    host.remove();
    if (old) Object.defineProperty(Range.prototype, "getBoundingClientRect", old);
    else Reflect.deleteProperty(Range.prototype, "getBoundingClientRect");
  }
});
