// @vitest-environment jsdom
import { expect, it } from "vitest";

import { GAP_CLASS, withoutCuts } from "./block-measure";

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
