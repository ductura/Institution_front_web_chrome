// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { accentVariations, accentInk, swatchHex } from "./accent-variations";
import { PagePalette, parsePalette } from "./PagePalette";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("offers distinct shades and related accents, including neutral and extreme inputs", () => {
  expect(swatchHex(120, 100, 50)).toBe("#00ff00");
  expect(accentInk("#ffffff")).toBe("#161719");
  expect(accentInk("#000000")).toBe("#ffffff");
  for (const light of [true, false]) {
    for (const hex of ["#000000","#ffffff","#888888","#ffff00","#ff0080","#5a8bdf"]) {
      const { shades, harmonies, readable } = accentVariations(hex, light);
      expect(new Set([...shades, ...harmonies]).size).toBe(12);
      for (const color of [readable, ...harmonies]) {
        expect(accentVariations(color, light).ratio).toBeGreaterThanOrEqual(4.5);
      }
    }
  }
});

it("previews without saving, then preserves tint on selection and contrast adjustment", () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const preview = vi.fn(), change = vi.fn();
  const render = (id: string) => act(() => root.render(h(PagePalette, {
    value: {id, tint: 22}, light: true, previewTint: vi.fn(), preview, change,
  })));
  try {
    render("tone-5-6");
    const color = host.querySelector<HTMLInputElement>(".customAccent input")!.value;
    expect(host.querySelector<HTMLInputElement>(".hexRow input")!.placeholder).toBe(color.toUpperCase());
    const option = host.querySelector<HTMLButtonElement>(".accentStrip button")!;
    act(() => { option.dispatchEvent(Object.assign(new Event("pointerover", {bubbles:true}), {pointerType:"mouse"})); });
    const next = option.title.toLowerCase();
    expect(preview).toHaveBeenCalledWith(next);
    expect(change).not.toHaveBeenCalled();
    act(() => option.click());
    expect(change).toHaveBeenCalledWith({id:next, tint:22});
    render("#ffffff");
    act(() => host.querySelector<HTMLButtonElement>(".accentContrast button")!.click());
    const choice = parsePalette(change.mock.lastCall![0]);
    expect(choice.tint).toBe(22);
    expect(accentVariations(choice.id, true).ratio).toBeGreaterThanOrEqual(4.5);
  } finally { act(() => root.unmount()); }
});
