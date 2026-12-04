// @vitest-environment jsdom
// ED-CIJELI: the table dialog's bar edits fills and merges. Invented cells.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TableDialog, type TableValue } from "./TableDialog.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

let mount: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); mount?.remove(); mount = null; root = null; });

const initial: TableValue = { rows: [["a", "b"], ["c", "d"]], header: true, stripes: false, landscape: false };

describe("TableDialog (ED-CIJELI)", () => {
  it("applies a header fill and a cell fill chosen in the bar", async () => {
    const onApply = vi.fn(() => true);
    mount = document.createElement("div"); document.body.append(mount); root = createRoot(mount);
    await act(async () => { root!.render(createElement(TableDialog, { initial, editing: false, onApply, onClose: vi.fn() })); });
    const selects = [...document.querySelectorAll<HTMLSelectElement>("select")];
    expect(selects).toHaveLength(2);
    const set = async (s: HTMLSelectElement, v: string) => { await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(s, v);
      s.dispatchEvent(new Event("change", { bubbles: true })); }); };
    await set(selects[0]!, "#fff3a3");
    await set(document.querySelectorAll<HTMLSelectElement>("select")[1]!, "#d9f2d0");
    const apply = [...document.querySelectorAll("button")].find((b) => b.textContent === "Spremi tablicu")!;
    await act(async () => { apply.click(); });
    const value = (onApply.mock.calls[0] as unknown as [TableValue])[0];
    expect(value.headerFill).toBe("#fff3a3");
    expect(value.cellFills).toEqual([{ row: 0, column: 0, color: "#d9f2d0" }]);
  });
});
