// @vitest-environment jsdom
import { expect, it } from "vitest";

import { blockBox, GAP_CLASS, withoutCuts } from "./block-measure";

const sheetWith = (gap: string) => {
  const sheet = document.createElement("article");
  sheet.style.minHeight = "10px";
  sheet.innerHTML = `<p>Ogledni ${gap}odlomak</p>`;
  return sheet;
};

it("reads a sheet cut inside a paragraph with the cuts taken out, and puts them back, also after an error", () => {
  const sheet = sheetWith(`<span class="${GAP_CLASS}" data-inline></span>`);
  expect(withoutCuts(sheet, () => sheet.dataset.measuring)).toBe("");
  expect(sheet.dataset.measuring).toBeUndefined();
  expect(() => withoutCuts(sheet, () => { throw new Error("read"); })).toThrow("read");
  expect(sheet.dataset.measuring).toBeUndefined();
  expect(sheet.style.minHeight).toBe("10px");
});

it("leaves a sheet cut only between blocks as it is", () => {
  const sheet = sheetWith(`<b class="${GAP_CLASS}"></b>`);
  expect(withoutCuts(sheet, () => sheet.dataset.measuring)).toBeUndefined();
});

it("leaves an inline gap inside an empty placeholder alone, but still measures cuts through text", () => {
  const sheet = document.createElement("article");
  sheet.innerHTML = `<div class="long-chapter-placeholder"><span class="${GAP_CLASS}" data-inline></span></div>`;
  expect(withoutCuts(sheet, () => sheet.dataset.measuring)).toBeUndefined();
  sheet.insertAdjacentHTML("beforeend", `<p>Prvi <span class="${GAP_CLASS}" data-inline></span>drugi</p>`);
  expect(withoutCuts(sheet, () => sheet.dataset.measuring)).toBe("");
  expect(sheet.dataset.measuring).toBeUndefined();
});

it("subtracts retained gaps exactly once from a placeholder, including under zoom", () => {
  const box = document.createElement("div");
  box.className = "long-chapter-placeholder";
  box.style.margin = "3px 0 7px";
  box.innerHTML = `<span class="${GAP_CLASS}" data-inline></span><span class="${GAP_CLASS}" data-inline></span>`;
  Object.defineProperty(box, "currentCSSZoom", { value: 2 });
  box.getBoundingClientRect = () => new DOMRect(0, 0, 200, 320);
  box.children[0]!.getBoundingClientRect = () => new DOMRect(0, 0, 200, 40);
  box.children[1]!.getBoundingClientRect = () => new DOMRect(0, 40, 200, 80);
  document.body.append(box);
  try {
    expect(blockBox(box)).toEqual({ height: 110, marginTop: 3, zoom: 2 });
  } finally {
    box.remove();
  }
});
