// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { useBrief } from "./brief";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const roots: (() => void)[] = [];
const cleanup = () => { for (const unmount of roots.splice(0)) unmount(); };
function renderHook<T>(use: () => T) {
  const result = {} as { current: T };
  const Probe = () => { result.current = use(); return null; };
  const root = createRoot(document.createElement("div"));
  act(() => root.render(h(Probe)));
  roots.push(() => act(() => root.unmount()));
  return { result };
}

afterEach(() => { cleanup(); window.sessionStorage.clear(); window.history.replaceState(null, "", "/"); });

describe("3-R11 the short view", () => {
  it("opens short and one press gives the whole page and back", () => {
    const { result } = renderHook(() => useBrief("a"));
    expect(result.current.brief).toBe(true);
    act(() => result.current.toggle());
    expect(result.current.brief).toBe(false);
    act(() => result.current.toggle());
    expect(result.current.brief).toBe(true);
  });

  it("stays whole when the reader comes back to the same work", () => {
    const first = renderHook(() => useBrief("a"));
    act(() => first.result.current.toggle());
    cleanup();
    expect(renderHook(() => useBrief("a")).result.current.brief).toBe(false);
    expect(renderHook(() => useBrief("b")).result.current.brief).toBe(true);
  });

  it("is whole for a return to a session or a part asked for by its address", () => {
    for (const address of ["/?sesija=2026-10-21T08%3A00%3A00Z", "/#o-zapisu"]) {
      window.history.replaceState(null, "", address);
      expect(renderHook(() => useBrief("a")).result.current.brief).toBe(false);
      cleanup();
    }
  });

  it("shows the whole page for a link to a part further down, and only for such a link", () => {
    const { result } = renderHook(() => useBrief("a"));
    const box = document.body.appendChild(document.createElement("div"));
    box.innerHTML = '<a href="/drugo">drugo</a><a href="#dolje"><span>dolje</span></a>';
    const press = (target: Element) => act(() => { result.current.onLink({ target } as unknown as Parameters<typeof result.current.onLink>[0]); });
    press(box.querySelector("a")!);
    expect(result.current.brief).toBe(true);
    press(box.querySelector("span")!);
    expect(result.current.brief).toBe(false);
    box.remove();
  });
});
