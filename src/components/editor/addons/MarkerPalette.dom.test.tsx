// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { getSchema } from "@tiptap/core";
import { expect, it, vi } from "vitest";

import { createEditorExtensionsV4, createEditorExtensionsV5, markerInk } from "@/editor";
import { MarkerPalette } from "./MarkerPalette";
import { MARKER_PALETTE } from "./marker-palette";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function luminance(hex: string) {
  return hex.match(/[\da-f]{2}/g)!.reduce((sum, pair, index) => {
    const n = parseInt(pair, 16) / 255;
    const linear = n <= 0.04045 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
    return sum + [0.2126, 0.7152, 0.0722][index] * linear;
  }, 0);
}

it.each([createEditorExtensionsV4, createEditorExtensionsV5])("displays all 51 colours and custom fills at AA contrast in %s", (extensions) => {
  const mark = getSchema(extensions()).marks.highlight!;
  const colors = [...MARKER_PALETTE.map(c => c.value), "#000000", "#ffffff", "#757575", "#767676", "#ff0000", "#0000ff"];
  for (const color of colors) {
    const ink = markerInk(color);
    const low = Math.min(luminance(ink), luminance(color));
    const high = Math.max(luminance(ink), luminance(color));
    expect((high + 0.05) / (low + 0.05), color).toBeGreaterThanOrEqual(4.5);
    expect(mark.spec.toDOM!(mark.create({ color }), true)).toEqual([
      "mark", { "data-color": color, style: `background-color:${color};color:${ink}` }, 0,
    ]);
  }
  expect(mark.spec.toDOM!(mark.create({ color: "#000000;display:none" }), true)).toEqual(["mark", {}, 0]);
});

it("reuses palette and custom colours across menus and keeps the last choice after removing a marker", () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const onPick = vi.fn();
  const onRemove = vi.fn();
  const open = (key: number, current?: string) => act(() => root.render(
    <MarkerPalette key={key} current={current} onPick={onPick} onRemove={onRemove} />,
  ));
  const click = (name: string) => act(() => [...host.querySelectorAll("button")].find(el => el.textContent?.includes(name))!.click());
  try {
    open(1);
    act(() => host.querySelector<HTMLButtonElement>('[aria-label^="Marker:"]')!.click());
    open(2, MARKER_PALETTE[0].value);
    expect(host.querySelector('[aria-pressed="true"]')?.textContent).toBe("✓");
    click("Ukloni marker");
    expect(onRemove).toHaveBeenCalledOnce();
    open(3);
    click("Zadnja boja");
    expect(onPick).toHaveBeenLastCalledWith(MARKER_PALETTE[0].value);
    const input = host.querySelector("input")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "#111111");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    open(4);
    click("Zadnja boja");
    expect(onPick).toHaveBeenLastCalledWith("#111111");
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});
