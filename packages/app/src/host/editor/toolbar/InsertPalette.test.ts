// @vitest-environment jsdom
// ED-OGL-4: Umetni as the sample's palette dialog: every command opens what it should, the search filters, nothing is offered twice.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { filterInsertEntries, InsertPalette, type InsertEntry } from "./InsertPalette";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; root = null; vi.useRealTimers(); });

const entries: InsertEntry[] = [
  { id: "table", label: "Tablica", hint: "s brojem i izvorom" },
  { id: "footnote", label: "Fusnota", hint: "objašnjenje na dnu" },
  { id: "formula", label: "Formula", disabled: true, hint: "Rad nije u novom obliku." },
];
async function render(onPick = vi.fn(), onClose = vi.fn()) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(h(InsertPalette, { open: true, title: "Umetni", entries, onClose, onPick })); });
  return { onPick, onClose };
}
const names = () => [...document.querySelectorAll("[data-insert]")].map((b) => b.getAttribute("data-insert"));

describe("InsertPalette", () => {
  it("shows the group and every command with its word beside it", async () => {
    await render();
    expect(document.body.textContent).toContain("Dodaj u tekst");
    expect(names()).toEqual(["table", "footnote", "formula"]);
    expect(document.querySelector('[data-insert="table"]')!.textContent).toBe("Tablicas brojem i izvorom");
    expect((document.querySelector('[data-insert="formula"]') as HTMLButtonElement).disabled).toBe(true);
  });
  it("filters by name or word and says when nothing is left", async () => {
    expect(filterInsertEntries(entries, "  FUS ").map((e) => e.id)).toEqual(["footnote"]);
    expect(filterInsertEntries(entries, "izvor").map((e) => e.id)).toEqual(["table"]);
    expect(filterInsertEntries(entries, "")).toHaveLength(3);
    expect(filterInsertEntries(entries, "xyz")).toEqual([]);
    await render();
    const input = document.querySelector("input[type=search]") as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "xyz");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(names()).toEqual([]);
    expect(document.body.textContent).toContain("Nema rezultata.");
  });
  it("closes first and then opens the chosen command; a disabled one does nothing", async () => {
    vi.useFakeTimers();
    const { onPick, onClose } = await render();
    await act(async () => { (document.querySelector('[data-insert="footnote"]') as HTMLButtonElement).click(); });
    expect(onClose).toHaveBeenCalledOnce();
    expect(onPick).not.toHaveBeenCalled();
    await act(async () => { vi.runAllTimers(); });
    expect(onPick).toHaveBeenCalledWith("footnote");
    await act(async () => { (document.querySelector('[data-insert="formula"]') as HTMLButtonElement).click(); });
    await act(async () => { vi.runAllTimers(); });
    expect(onPick).toHaveBeenCalledTimes(1);
  });
});
