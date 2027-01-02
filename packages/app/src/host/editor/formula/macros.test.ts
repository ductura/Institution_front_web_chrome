// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from "vitest";

import { loadKatex } from "./katex.ts";
import { macrosOf } from "./macros.ts";
import { formulasPastBudget, renderTex } from "./render.ts";

const macros = [
  { name: "\\RR", args: 0, body: "\\mathbb{R}" },
  { name: "\\first", args: 2, body: "#1" },
];

describe("formula macros of a work (ED-POB-44)", () => {
  beforeAll(async () => { await loadKatex(); });

  it("draws a formula that calls them, and only with them", () => {
    expect(renderTex("x \\in \\RR", false).ok).toBe(false);
    const drawn = renderTex("x \\in \\RR", false, undefined, macros);
    expect(drawn.ok).toBe(true);
    expect(drawn.html).toContain('mathbb">R<');
  });

  it("takes every declared argument, also one the body does not use", () => {
    const math = (tex: string) => /<mrow>[\s\S]*<\/mrow>/u.exec(renderTex(tex, false, undefined, macros).html)![0];
    expect(math("\\first{a}{b}")).toBe(math("a"));
  });

  it("counts them in the bound of a whole work and reads them from a document", () => {
    expect(formulasPastBudget([{ tex: "\\RR", display: false }], macros)).toEqual([false]);
    expect(macrosOf({ formulaMacros: macros })).toBe(macros);
    expect(macrosOf({ formulaMacros: null })).toEqual([]);
  });
});
