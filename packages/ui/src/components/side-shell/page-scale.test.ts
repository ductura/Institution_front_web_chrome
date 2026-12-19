import { describe, expect, it } from "vitest";
import { cssZoomOf, PAGE_BASE_H, PAGE_BASE_W, PAGE_MAX, pageScale } from "./page-scale";

describe("pageScale (DIZ-TECNA-LJESTVICA)", () => {
  it("keeps the app at its own size up to the reference width", () => {
    expect(pageScale(400, 800)).toBe(1);
    expect(pageScale(1050, 800)).toBe(1);
    expect(pageScale(1250, 800)).toBe(1);
    expect(pageScale(PAGE_BASE_W, 800)).toBe(1);
  });

  it("grows in proportion to the window width", () => {
    expect(pageScale(1536, 740)).toBe(1.2);
    expect(pageScale(1920, 960)).toBe(1.5);
    expect(pageScale(2560, 1300)).toBe(2);
  });

  it("is held back by a short window so the menus still fit", () => {
    expect(pageScale(2560, 1080)).toBe(Math.round((1080 / PAGE_BASE_H) * 100) / 100);
    expect(pageScale(1920, 500)).toBe(1);
  });

  it("stops at the largest scale and ignores a missing size", () => {
    expect(pageScale(10000, 10000)).toBe(PAGE_MAX);
    expect(pageScale(Number.NaN, 800)).toBe(1);
    expect(pageScale(1920, Number.NaN)).toBe(1);
  });
});

describe("cssZoomOf", () => {
  it("reads the zoom an element is drawn at", () => {
    expect(cssZoomOf({ currentCSSZoom: 1.5 } as unknown as Element)).toBe(1.5);
  });

  it("falls back to 1 without a usable zoom", () => {
    expect(cssZoomOf(null)).toBe(1);
    expect(cssZoomOf(undefined)).toBe(1);
    expect(cssZoomOf({} as Element)).toBe(1);
    expect(cssZoomOf({ currentCSSZoom: 0 } as unknown as Element)).toBe(1);
    expect(cssZoomOf({ currentCSSZoom: Number.NaN } as unknown as Element)).toBe(1);
  });
});
