// @vitest-environment jsdom
import { act, createElement as h, createRef } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { sheetRevisionZeroDocument } from "../../../../../editor-core/src/sheet/index.ts";
import { SheetGrid } from "./SheetGrid";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("finishes a formula-bar draft exactly once before comparison and refuses an invalid draft without losing it", async () => {
  const host = document.createElement("div"), root = createRoot(host);
  const finishEdit = createRef<() => boolean>();
  const onChange = vi.fn();
  try {
    await act(async () => root.render(h(SheetGrid, { document: sheetRevisionZeroDocument(), state: "ready", onChange, finishEdit })));
    const input = host.querySelector<HTMLInputElement>("[data-sheet-formula-bar] input")!;
    const type = (text: string) => act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await type("19");
    act(() => { expect(finishEdit.current?.()).toBe(true); expect(finishEdit.current?.()).toBe(true); });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0]![0].sheets[0].cells.A1).toEqual({ value: 19 });
    const tooLong = "x".repeat(1001);
    await type(tooLong);
    act(() => { expect(finishEdit.current?.()).toBe(false); });
    expect(input.value).toBe(tooLong);
    expect(onChange).toHaveBeenCalledTimes(1);
  } finally { act(() => root.unmount()); }
});
