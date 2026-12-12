import { describe, expect, it } from "vitest";

import { currentPage, pageLabel, readZoomPercent, zoomLabel } from "./page-zoom-model";

const breaks = [{ pos: 100, page: 2 }, { pos: 250, page: 3 }];

describe("page and zoom of the status bar", () => {
  it("finds the page of the caret from the breaks", () => {
    expect(currentPage(breaks, 0)).toBe(1);
    expect(currentPage(breaks, 100)).toBe(2);
    expect(currentPage(breaks, 249)).toBe(2);
    expect(currentPage(breaks, 900)).toBe(3);
    expect(currentPage([], 5)).toBe(1);
  });

  it("says the page in words and nothing while not paged", () => {
    expect(pageLabel(2, 5)).toBe("Stranica 2 od 5");
    expect(pageLabel(9, 5)).toBe("Stranica 5 od 5");
    expect(pageLabel(1, 0)).toBeNull();
  });

  it("reads the zoom from the root and falls back to 100", () => {
    expect(readZoomPercent("115")).toBe(115);
    expect(readZoomPercent(undefined)).toBe(100);
    expect(readZoomPercent("abc")).toBe(100);
    expect(readZoomPercent("9000")).toBe(100);
    expect(zoomLabel(150)).toBe("Veličina teksta 150 %");
  });
});
