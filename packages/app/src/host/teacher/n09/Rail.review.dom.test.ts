// @vitest-environment jsdom
// Review threads on PR #2051: the legend offers only the marks that are drawn (replay narrowed to one paragraph), and Escape
// in an open picker closes the picker without closing the window around the rail.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Rail } from "./Rail";
import { railMessages as r } from "./rail.messages.hr";
import type { Histories } from "./video";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const paste = (index: number) => ({ entry: "change", index, kind: "insert", source: "paste", before: "", after: "x", removed: "", inserted: "pasted text" });
const histories = new Map([["a", [paste(1)]], ["b", [paste(2)]]]) as unknown as Histories;

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

function mount(steps: number[], onWindowKey = vi.fn()) {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h("div", { onKeyDown: onWindowKey },
    h(Rail, { steps, place: 0, n: 0, total: 2, held: false, spans: [], histories, percent: 0, session: null, onSeek: () => {} }))));
  return { host, onWindowKey };
}
const legendButton = (host: HTMLElement) => [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === r.legendPaste)!;
const items = (host: HTMLElement) => host.querySelectorAll('[data-picker="legend"] button');

describe("Rail: review threads", () => {
  it("offers in the legend only the marks that are on the narrowed track", () => {
    const whole = mount([0, 1, 2]);
    act(() => legendButton(whole.host).click());
    expect(items(whole.host).length).toBe(2);
    act(() => root?.unmount()); root = null; document.body.innerHTML = "";

    const narrowed = mount([0, 1]);
    act(() => legendButton(narrowed.host).click());
    expect(items(narrowed.host).length).toBe(1);
  });

  it("closes only the picker on Escape and lets the second Escape through to the window", () => {
    const { host, onWindowKey } = mount([0, 1, 2]);
    const button = legendButton(host);
    act(() => button.click());
    expect(host.querySelector('[data-picker="legend"]')).not.toBeNull();
    act(() => { button.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
    expect(host.querySelector('[data-picker="legend"]')).toBeNull();
    expect(onWindowKey).not.toHaveBeenCalled();
    act(() => { button.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
    expect(onWindowKey).toHaveBeenCalledTimes(1);
  });
});
