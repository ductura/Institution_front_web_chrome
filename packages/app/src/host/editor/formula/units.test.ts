import { describe, expect, it } from "vitest";
import { buildTex } from "../stem/latex.ts";
import { calcSteps, formatNumber, formatUnit, isMultiline, normalizeUnits } from "./units.ts";
import { renderTex } from "./render.ts";

describe("formatNumber", () => {
  it("uses a decimal comma and groups only from five digits", () => {
    expect(formatNumber("9.81")).toBe("9{,}81");
    expect(formatNumber("9,81")).toBe("9{,}81");
    expect(formatNumber("1234.5")).toBe("1234{,}5");
    expect(formatNumber("12345.5")).toBe("12\\,345{,}5");
    expect(formatNumber("-3")).toBe("-3");
    expect(formatNumber("1.5e3")).toBe("1{,}5\\cdot 10^{3}");
  });
  it("refuses what is not a number", () => {
    for (const bad of ["", "abc", "1..2", "1,2,3", "\\frac{1}{2}"]) expect(formatNumber(bad), bad).toBeNull();
  });
});

describe("formatUnit", () => {
  it("writes units upright with thin spaces and negative powers", () => {
    expect(formatUnit("m/s^2")).toBe("\\mathrm{m\\,s^{-2}}");
    expect(formatUnit("kg.m/s^2")).toBe("\\mathrm{kg\\,m\\,s^{-2}}");
    expect(formatUnit("N*m")).toBe("\\mathrm{N\\,m}");
    expect(formatUnit("m^{3}")).toBe("\\mathrm{m^{3}}");
    expect(formatUnit("%")).toBe("\\mathrm{\\%}");
  });
  it("refuses an unreadable unit", () => {
    for (const bad of ["", "m/s/s", "m^x", "\\frac{a}{b}", "m{}"]) expect(formatUnit(bad), bad).toBeNull();
  });
});

describe("normalizeUnits", () => {
  it("turns \\SI, \\num and \\unit into plain TeX", () => {
    expect(normalizeUnits("a = \\SI{9.81}{m/s^2}")).toBe("a = {9{,}81}\\,\\mathrm{m\\,s^{-2}}");
    expect(normalizeUnits("\\num{0.5}")).toBe("{0{,}5}");
    expect(normalizeUnits("\\unit{kg}")).toBe("\\mathrm{kg}");
  });
  it("leaves text without macros and unreadable macros as typed", () => {
    expect(normalizeUnits("\\frac{a}{b}")).toBe("\\frac{a}{b}");
    expect(normalizeUnits("\\SI{x}{m}")).toBe("\\SI{x}{m}");
    expect(normalizeUnits("\\SI{1}")).toBe("\\SI{1}");
    expect(normalizeUnits("\\SIX{1}{m}")).toBe("\\SIX{1}{m}");
  });
});

describe("calcSteps", () => {
  it("aligns at = and numbers the steps", () => {
    expect(calcSteps(["F = m a", "= 2 \\cdot 3", " ", "= 6"])).toBe(
      "\\begin{align*}\nF &= m a \\tag{1} \\\\\n&= 2 \\cdot 3 \\tag{2} \\\\\n&= 6 \\tag{3}\n\\end{align*}",
    );
  });
  it("is null with nothing to calculate", () => {
    expect(calcSteps([])).toBeNull();
    expect(calcSteps(["  "])).toBeNull();
  });
  it("makes a multi-line formula", () => {
    expect(isMultiline(calcSteps(["a = b"])!)).toBe(true);
    expect(isMultiline("\\frac{a}{b}")).toBe(false);
  });
});

describe("render and LaTeX export show the same thing", () => {
  const steps = "\\begin{align*} F &= m a \\tag{1} \\\\ &= \\SI{2.5}{kg} \\cdot \\SI{9.81}{m/s^2} \\tag{2} \\end{align*}";
  it("renders units and numbered steps in KaTeX", () => {
    const r = renderTex(steps, true);
    expect(r.ok).toBe(true);
    expect(r.html).toContain("katex-tag");
    expect(r.html).toContain("mtable");
    expect(r.html).not.toContain("katex-error");
  });
  it("a bad unit shows the source, not a silent drop", () => {
    expect(renderTex("\\SI{1}{m/s/s}", false).ok).toBe(false);
  });
  const doc = {
    nodes: [
      { type: "formula", id: "f1", tex: "v = \\SI{3.6}{km/h}" },
      { type: "formula", id: "f2", tex: steps },
      { type: "paragraph", id: "p1", children: [{ type: "inlineFormula", tex: "\\num{1.5}\\,\\unit{m}" }] },
    ],
    sources: [],
  } as never;
  const tex = buildTex(doc, { title: "t", citations: { inText: () => "", entry: () => "", order: (s) => s } });
  it("LaTeX export has no siunitx macros and the same units", () => {
    expect(tex).not.toContain("\\SI{");
    expect(tex).toContain("\\begin{equation}\\label{eq:f1}\nv = {3{,}6}\\,\\mathrm{km\\,h^{-1}}\n\\end{equation}");
    expect(tex).toContain("${1{,}5}\\,\\mathrm{m}$");
  });
  it("a calculation is not wrapped in equation, and its last step carries the label", () => {
    expect(tex).not.toMatch(/\\begin\{equation\}(?:(?!\\end\{equation\}).)*\\begin\{align/s);
    expect(tex).toContain("\\tag{2}\\label{eq:f2}");
    expect(tex).toContain("{2{,}5}\\,\\mathrm{kg}");
  });
});
