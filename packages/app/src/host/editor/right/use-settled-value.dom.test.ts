// @vitest-environment jsdom
import { act, createElement as h, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useSettledValue, ViewShownContext, HIDDEN_VIEW_DELAY_MS } from "./use-settled-value";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

// Stands for an analysis: it runs for every distinct value the hook hands out.
function mount(analysis: (value: string) => void, node: (value: string, hidden: boolean) => void = () => {}) {
  const host = document.createElement("div");
  const root = createRoot(host);
  function Probe({ value, hidden }: { value: string; hidden: boolean }): ReactNode {
    const settled = useSettledValue(value, hidden ? HIDDEN_VIEW_DELAY_MS : 500);
    analysis(settled);
    node(settled, hidden);
    return h("p", null, settled);
  }
  const render = (value: string, hidden = false) => act(() => root.render(h(ViewShownContext.Provider, { value: !hidden }, h(Probe, { value, hidden }))));
  return { host, render, stop: () => act(() => root.unmount()) };
}

it("takes the first value at once", () => {
  const ran: string[] = [];
  const view = mount((value) => { if (ran.at(-1) !== value) ran.push(value); });
  view.render("a");
  expect(view.host.textContent).toBe("a");
  expect(ran).toEqual(["a"]);
  view.stop();
});

it("does not hand out a value per keystroke inside the window, and hands out the last one after it", () => {
  const ran: string[] = [];
  const view = mount((value) => { if (ran.at(-1) !== value) ran.push(value); });
  view.render("a");
  for (const value of ["ab", "abc", "abcd"]) {
    view.render(value);
    act(() => { vi.advanceTimersByTime(300); }); // typing: the next key comes before the rest of 500 ms
  }
  expect(view.host.textContent).toBe("a");
  expect(ran).toEqual(["a"]);
  act(() => { vi.advanceTimersByTime(500); });
  expect(view.host.textContent).toBe("abcd");
  expect(ran).toEqual(["a", "abcd"]);
  view.stop();
});

it("waits much longer for a value nobody looks at", () => {
  const ran: string[] = [];
  const view = mount((value) => { if (ran.at(-1) !== value) ran.push(value); });
  view.render("a", true);
  view.render("ab", true);
  act(() => { vi.advanceTimersByTime(HIDDEN_VIEW_DELAY_MS - 1); });
  expect(ran).toEqual(["a"]);
  act(() => { vi.advanceTimersByTime(1); });
  expect(ran).toEqual(["a", "ab"]);
  view.stop();
});
