// @vitest-environment jsdom
// R-74 and R-170: what the comment and declaration layers say at a step, turned on and off.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { setSheetLayer } from "./replay-layers";
import { sheetLayerMessages as m } from "./sheet-layers.messages.hr";
import { StepAnnotations } from "./StepAnnotations";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
  act(() => { root?.unmount(); setSheetLayer("declaration", true); });
  root = null;
  document.body.innerHTML = "";
});

function mount(declarations: readonly number[] | null, n: number, onSeek = vi.fn()) {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(StepAnnotations, { state: "ready", rows: [], declarations, n, onOpen: () => undefined, onSeek })));
  return host;
}

describe("the declaration layer", () => {
  it("shows a declaration only from its step and jumps to it", () => {
    const seek = vi.fn();
    expect(mount([4], 3).textContent).toContain(m.declarationLater);
    act(() => root!.unmount());
    const host = mount([4], 5, seek);
    act(() => host.querySelector("button")!.click());
    expect(seek).toHaveBeenCalledWith(4);
  });

  it("says when the record does not tell the step", () => {
    expect(mount([], 3).textContent).toContain(m.declarationUnknown);
  });

  it("says that it is hidden when the layer is off", () => {
    const host = mount([2], 3);
    act(() => setSheetLayer("declaration", false));
    expect(host.textContent).toContain(m.hiddenDeclaration);
    expect(host.querySelector("button")).toBeNull();
  });
});
