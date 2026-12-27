import { describe, expect, it } from "vitest";

import { DEFAULT_VIEW, EDITOR_LOOK_ATTRIBUTE, markEditorLook, shellCss, widthPx, withOutline, withWidth, WIDTH_KEYS } from "./shell-model";

// ED-PROTOTIP-USKLADI: the prototype's look is on only while the workspace is open.
describe("markEditorLook", () => {
  it("marks the page and takes the mark off again", () => {
    const attrs = new Map<string, string>();
    const root = { setAttribute: (k: string, v: string) => attrs.set(k, v), removeAttribute: (k: string) => attrs.delete(k) } as unknown as HTMLElement;
    const off = markEditorLook(root);
    expect(attrs.get(EDITOR_LOOK_ATTRIBUTE)).toBe("");
    off();
    expect(attrs.has(EDITOR_LOOK_ATTRIBUTE)).toBe(false);
  });

  // The server may already have put the attribute on <html>; leaving the editor still clears it.
  it("clears an attribute that the server rendered", () => {
    const attrs = new Map<string, string>([[EDITOR_LOOK_ATTRIBUTE, ""]]);
    const root = { setAttribute: (k: string, v: string) => attrs.set(k, v), removeAttribute: (k: string) => attrs.delete(k) } as unknown as HTMLElement;
    markEditorLook(root)();
    expect(attrs.has(EDITOR_LOOK_ATTRIBUTE)).toBe(false);
  });
});

// WEB-2136: widths are the prototype's (rail 248/288/340, panel 300/340/400).
describe("widths", () => {
  it("gives the prototype's pixels for each size", () => {
    expect(WIDTH_KEYS.map((k) => widthPx("rail", k))).toEqual([248, 288, 340]);
    expect(WIDTH_KEYS.map((k) => widthPx("panel", k))).toEqual([300, 340, 400]);
  });
  it("changes one side and leaves the other and the outline as they were", () => {
    const v = withWidth(withOutline(DEFAULT_VIEW, true), "panel", "wide");
    expect(v).toEqual({ outlineOnly: true, widths: { rail: "narrow", panel: "wide" } });
  });
});

describe("shellCss", () => {
  it("sets both widths and draws every block in the default view", () => {
    const css = shellCss(withWidth(DEFAULT_VIEW, "rail", "wide"));
    expect(css).toContain("--rail-w: 340px !important");
    expect(css).toContain("@media (min-width: 1161px) { [style*=\"--panel-w\"] { --panel-w: round(down, clamp(326px, 25.2vw, 398px), 1px) !important; } }");
    expect(css).not.toContain("ProseMirror");
  });
  it("shows only h1–h3 in the outline view", () => {
    expect(shellCss(withOutline(DEFAULT_VIEW, true))).toContain("#sadrzaj .ProseMirror > :not(h1):not(h2):not(h3) { display: none !important; }");
  });
  // ED-SIRINE-PANELA: the default columns are the sample's `--left`/`--right`; the wider choices keep their pixels.
  it("gives the default columns the sample's widths and keeps the wider choices", () => {
    expect(shellCss(DEFAULT_VIEW)).toContain("--rail-w: round(down, clamp(236px, 18.3vw, 292px), 1px) !important");
    expect(shellCss(withWidth(DEFAULT_VIEW, "rail", "medium"))).toContain("--rail-w: 288px !important");
    expect(shellCss(withWidth(DEFAULT_VIEW, "panel", "medium"))).toContain("--panel-w: 340px !important");
  });
});
