// @vitest-environment jsdom
// ED-TECNA-LJESTVICA: above 1440 px the editor is drawn with CSS zoom. The spelling menu is placed from a hidden fixed
// anchor; the clicked word's rect is screen px, so the anchor's own px must be divided by the zoom, otherwise the menu
// lands a third away from the word at 1920 px. The word and its suggestions are invented.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("./plugin", () => ({
  hitAt: () => ({ word: "kompostr", from: 1, to: 9 }),
  replaceHit: () => null,
}));

import type { SpellingController } from "./controller";
import { SpellingPopover } from "./SpellingPopover";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let host: HTMLElement;
let zoom: number | undefined;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  zoom = undefined;
  Object.defineProperty(HTMLElement.prototype, "currentCSSZoom", { configurable: true, get: () => zoom });
});
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  host.remove();
  delete (HTMLElement.prototype as { currentCSSZoom?: number }).currentCSSZoom;
});

function openAt(rect: { left: number; top: number; width: number; height: number }) {
  const dom = document.createElement("div");
  const word = document.createElement("span");
  word.dataset.spell = "";
  word.getBoundingClientRect = () => ({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height, x: rect.left, y: rect.top, toJSON: () => ({}) }) as DOMRect;
  dom.append(word);
  host.append(dom);
  const editor = { view: { dom, posAtDOM: () => 1, focus: () => {} }, state: {} } as never;
  const controller = { speller: { suggest: () => ["kompost"] } } as unknown as SpellingController;
  root = createRoot(host);
  act(() => root!.render(h(SpellingPopover, { editor, controller })));
  act(() => { word.click(); });
  return [...host.querySelectorAll<HTMLElement>("span[aria-hidden='true']")].find((s) => s.style.height)!;
}

it("writes the anchor in the zoomed CSS px, so on screen it sits on the word", () => {
  zoom = 1.33;
  const anchor = openAt({ left: 266, top: 133, width: 66.5, height: 26.6 });
  expect(parseFloat(anchor.style.left)).toBeCloseTo(200, 5);
  expect(parseFloat(anchor.style.top)).toBeCloseTo(100, 5);
  expect(parseFloat(anchor.style.width)).toBeCloseTo(50, 5);
  expect(parseFloat(anchor.style.height)).toBeCloseTo(20, 5);
});

it("without zoom (no currentCSSZoom) the anchor takes the rect as it is", () => {
  const anchor = openAt({ left: 266, top: 133, width: 66.5, height: 26.6 });
  expect(anchor.style.left).toBe("266px");
  expect(anchor.style.top).toBe("133px");
});
