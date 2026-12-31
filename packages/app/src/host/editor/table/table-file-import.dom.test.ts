// @vitest-environment jsdom
// The file button of the new-table dialog: one sheet goes in at once, a workbook asks which. Invented data.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { xlsxOf } from "../sheet-import/xlsx-fixture";
import { TableFileImport } from "./TableFileImport";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

async function choose(name: string, bytes: Uint8Array) {
  const onImport = vi.fn();
  const mount = document.body.appendChild(document.createElement("div"));
  root = createRoot(mount);
  act(() => root!.render(createElement(TableFileImport, { onImport, children: null })));
  const input = mount.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, "files", { value: [{ name, size: bytes.byteLength, arrayBuffer: async () => bytes.slice().buffer }] });
  await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
  return { mount, onImport };
}

const sheet = (value: number) => `<sheetData><row r="1"><c r="A1"><v>${value}</v></c><c r="B1"><v>2</v></c></row></sheetData>`;

describe("table from a file in the dialog", () => {
  it("inserts a CSV at once", async () => {
    const { onImport } = await choose("t.csv", new TextEncoder().encode("a;b\n1;2\n"));
    await vi.waitFor(() => expect(onImport).toHaveBeenCalledWith({ header: true, rows: [["a", "b"], ["1", "2"]] }));
  });

  it("asks for the sheet of a workbook with more than one", async () => {
    const { mount, onImport } = await choose("t.xlsx", await xlsxOf({ stored: true, sheets: [{ name: "Prvi", xml: sheet(1) }, { name: "Drugi", xml: sheet(7) }] }));
    await vi.waitFor(() => expect(mount.querySelector("fieldset")).not.toBeNull());
    expect(onImport).not.toHaveBeenCalled();
    await act(async () => { [...mount.querySelectorAll("button")].find((b) => b.textContent === "Drugi")!.click(); });
    await vi.waitFor(() => expect(onImport).toHaveBeenCalledWith({ header: false, rows: [["7", "2"]] }));
  });

  it("says why a file is refused", async () => {
    const { mount, onImport } = await choose("t.csv", new TextEncoder().encode("\n"));
    await vi.waitFor(() => expect(mount.querySelector('[role="alert"]')?.textContent).toContain("nijedne popunjene"));
    expect(onImport).not.toHaveBeenCalled();
  });
});
