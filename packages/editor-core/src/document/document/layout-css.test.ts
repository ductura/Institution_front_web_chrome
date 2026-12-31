import { describe, expect, it } from "vitest";
import { DOCUMENT_COLORS } from "./layout-v5";
import { DOCUMENT_COLOR_SHADES, layoutCss, layoutCssText } from "./layout-css";

describe("how paragraph layout is drawn (ED-POB-118)", () => {
  it("draws nothing for a block without layout, and only the keys it has", () => {
    expect(layoutCss(null)).toEqual({});
    expect(layoutCss({ keepWithNext: true, pageBreakBefore: false })).toEqual({});
    expect(Object.keys(layoutCss({ spaceAfter: 0 }))).toEqual(["marginBlockEnd"]);
  });

  it("scales lengths with the sheet and line spacing with the font's single line", () => {
    expect(layoutCss({ lineSpacing: 150, firstLineIndent: -709, spaceBefore: 240 })).toEqual({
      lineHeight: "calc(var(--pg-single, 1.15) * 1.5)",
      textIndent: "max(var(--indent-floor, -99em), calc(var(--pg-w, 49.6em) * -0.059552))",
      marginBlockStart: "calc(var(--pg-w, 49.6em) * 0.020159)",
    });
  });

  it("draws only the chosen border sides, in the text shade, and shading in the fill shade", () => {
    const css = layoutCss({ border: { sides: ["top", "bottom"], style: "dashed", width: 8, color: "blue" }, shading: "grey" });
    expect(css.borderTop).toBe("max(1px, calc(var(--pg-w, 49.6em) * 0.00168)) dashed #1849dc");
    expect(css.borderBottom).toBe(css.borderTop);
    expect(css).not.toHaveProperty("borderLeft");
    expect(css).toMatchObject({ backgroundColor: "#ebebeb", color: "#191917" });
  });

  it("leaves a numbered item room for its number inside a border", () => {
    const css = layoutCss({ border: { sides: ["left"], style: "single", width: 8 } });
    expect(css).not.toHaveProperty("padding");
    expect(css.paddingInlineStart).toBe("calc(var(--list-gutter, 0px) + calc(var(--pg-w, 49.6em) * 0.00672))");
    expect(layoutCss({ firstLineIndent: 709 }).textIndent).toBe("calc(var(--pg-w, 49.6em) * 0.059552)");
  });

  it("has both shades for every colour name and writes a style attribute", () => {
    expect(Object.keys(DOCUMENT_COLOR_SHADES)).toEqual([...DOCUMENT_COLORS]);
    expect(layoutCssText({ lineSpacing: 100 })).toBe("line-height: calc(var(--pg-single, 1.15) * 1);");
  });
});
