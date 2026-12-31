// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, test } from "vitest";

import { setExpansionLimit } from "../../../../../../src/components/editor/rich/blocks/katex-bound.ts";
import { renderTex as renderPlain } from "../../../../../../src/components/editor/rich/blocks/katex-render";
import { loadKatex } from "./katex.ts";
import { renderTex } from "./render.ts";
import { texProblem } from "./tex-errors.ts";

beforeAll(() => loadKatex());
afterEach(() => setExpansionLimit());

const macro = "\\def\\pair#1{#1+#1} \\pair{abc}";
const ordinary = ["\\frac{a}{b}+\\sqrt{x}", "\\sum_{i=1}^{n} a_i \\le \\int_0^1 f(x)\\,dx", "\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}", "\\ce{2H2 + O2 -> 2H2O}", macro];

describe("the bound on what a formula expands to", () => {
  test("ordinary formulas are drawn under the real bound", () => {
    for (const tex of ordinary) expect(renderTex(tex, true).ok, tex).toBe(true);
  });

  test("a formula over a lowered bound is not drawn and says why, wherever it is read", () => {
    setExpansionLimit(5);
    expect(renderTex(macro, true)).toEqual({ html: "", ok: false, tooLarge: true });
    expect(texProblem(macro, true)?.text).toContain("preopsežna");
    expect(renderPlain(macro, true)).toEqual({ html: macro, ok: false });
    expect(renderTex("a+b", true).ok).toBe(true);
  });

  test("arguments count before they are copied into the body", () => {
    // The definition alone is within the bound; only the two copies of the argument pass it.
    const tex = "\\def\\pair#1{#1#1} \\pair{abcdefgh}";
    setExpansionLimit(12);
    expect(renderTex(tex, true).tooLarge).toBe(true);
    setExpansionLimit(40);
    expect(renderTex(tex, true).ok).toBe(true);
  });
});
