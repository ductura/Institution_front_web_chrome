// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";

import { pageFormatOf } from "../page-format/page-format-of";
import { DEFAULT_PROFILE_ID, profileById } from "../../../../test-fakes/example-profiles";
import { clearSheetGeometry, markSheet, setSheetGeometry } from "./sheet-geometry";

const format = pageFormatOf(profileById(DEFAULT_PROFILE_ID));
const sheet = () => document.createElement("article");
const px = (el: HTMLElement, name: string) => parseFloat(el.style.getPropertyValue(name));

describe("the measures of the paper", () => {
  it("sets the faculty's margins and type from the width of an A4 page", () => {
    const el = sheet();
    markSheet(el, true);
    const geometry = setSheetGeometry(el, format, true, 794)!;
    expect(el.dataset).toMatchObject({ paged: "", pages: "a4" });
    expect(px(el, "--pg-ml")).toBeCloseTo((format.margins.left * 794) / 21, 3);
    expect(px(el, "--pg-fs")).toBeCloseTo((format.size * 0.03528 * 794) / 21, 3);
    expect(px(el, "--pg-gap")).toBe(26);
    expect(geometry.height).toBe(px(el, "--pg-h"));
  });

  it("leaves the type and the side margins of a phone to the reflowed sheet", () => {
    const el = sheet();
    markSheet(el, true);
    setSheetGeometry(el, format, true, 794);
    markSheet(el, false);
    setSheetGeometry(el, format, false, 390);
    expect(el.dataset.paged).toBeUndefined();
    expect(el.dataset.pages).toBe("paper");
    expect(el.style.getPropertyValue("--pg-font")).toBe("");
    expect([px(el, "--pg-mt"), px(el, "--pg-h"), px(el, "--pg-gap")]).toEqual([42, 616, 16]);
  });

  it("keeps unchanged phone cover type while typing and follows the current text size", () => {
    const el = sheet();
    const text = document.createElement("div");
    el.append(text);
    document.body.append(el);
    try {
      text.style.fontSize = "18px";
      markSheet(el, true);
      setSheetGeometry(el, format, true, 794);
      const desktop = el.style.cssText;
      markSheet(el, false);
      const first = setSheetGeometry(el, format, false, 360, text)!;
      expect(el.style.getPropertyValue("--pg-font")).toBe(first.font);
      expect(px(el, "--pg-fs")).toBe(18);
      expect(el.style.getPropertyValue("--pg-lh")).toBe("");
      expect(el.style.getPropertyValue("--pg-after")).toBe("");
      const set = vi.spyOn(el.style, "setProperty");
      const remove = vi.spyOn(el.style, "removeProperty");
      expect(setSheetGeometry(el, format, false, 360, text)).toEqual(first);
      expect(set).not.toHaveBeenCalled();
      expect(remove).not.toHaveBeenCalled();

      text.style.fontSize = "20px";
      expect(setSheetGeometry(el, format, false, 360, text)).toEqual(first);
      expect(set.mock.calls).toEqual([["--pg-fs", "20px"]]);
      expect(px(el, "--pg-fs")).toBe(20);
      setSheetGeometry(el, format, false, 360);
      expect(el.style.getPropertyValue("--pg-font")).toBe("");
      expect(el.style.getPropertyValue("--pg-fs")).toBe("");
      markSheet(el, true);
      setSheetGeometry(el, format, true, 794);
      expect(el.style.cssText).toBe(desktop);
    } finally {
      el.remove();
    }
  });

  it("sets nothing on a sheet that is not drawn, and clears all it set", () => {
    const el = sheet();
    expect(setSheetGeometry(el, format, true)).toBeNull();
    expect(el.getAttribute("style")).toBeNull();
    markSheet(el, true);
    setSheetGeometry(el, format, true, 794);
    clearSheetGeometry(el);
    expect(el.style).toHaveLength(0);
    expect(Object.keys(el.dataset)).toEqual([]);
  });
});
