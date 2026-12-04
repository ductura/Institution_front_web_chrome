// @vitest-environment jsdom
// The palette's "Sadržaj na listu" and "Diktiraj" ask the toolbar through this event; it answers only while it can.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { requestToolbarAction, toolbarActionOffered, useToolbarActionRequest } from "./palette-request";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => { act(() => { root?.unmount(); }); root = null; });

function mount(run: () => void, enabled: boolean) {
  const Probe = () => { useToolbarActionRequest("dictate", run, enabled); return null; };
  root = createRoot(document.createElement("div"));
  act(() => { root!.render(createElement(Probe)); });
}

describe("toolbar palette requests", () => {
  it("is not offered and not answered while no toolbar listens", () => {
    expect(toolbarActionOffered("dictate")).toBe(false);
    expect(requestToolbarAction("dictate")).toBe(false);
  });

  it("answers a request for its own name and says it is offered", () => {
    const run = vi.fn();
    mount(run, true);
    expect(toolbarActionOffered("dictate")).toBe(true);
    expect(requestToolbarAction("sheetToc")).toBe(false);
    expect(requestToolbarAction("dictate")).toBe(true);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("is not offered while disabled, and is withdrawn on unmount", () => {
    const run = vi.fn();
    mount(run, false);
    expect(toolbarActionOffered("dictate")).toBe(false);
    expect(requestToolbarAction("dictate")).toBe(false);
    act(() => { root!.unmount(); });
    root = null;
    mount(run, true);
    act(() => { root!.unmount(); });
    root = null;
    expect(toolbarActionOffered("dictate")).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });
});
