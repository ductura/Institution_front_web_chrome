// ED-POB-145: rows of one aligned formula are (3a), (3b); words between them get no letter.
import { describe, expect, it } from "vitest";

import { isSubNumbered, subNumbered } from "./align.ts";
import { renderTex } from "./render.ts";

const TEX = "\\begin{align} x &= 1 \\\\ \\text{odakle slijedi} \\notag \\\\ y &= \\begin{pmatrix} 1 \\\\ 2 \\end{pmatrix} \\end{align}";

describe("subNumbered", () => {
  it("letters the rows after the formula's number and skips a row of words", () => {
    expect(subNumbered(TEX, "(3)")).toBe("\\begin{align*} x &= 1 \\tag{3a}\\\\ \\text{odakle slijedi}\\\\ y &= \\begin{pmatrix} 1 \\\\ 2 \\end{pmatrix} \\tag{3b}\\end{align*}");
    expect(subNumbered("\\begin{align} a \\tag{x} \\\\ b \\\\ \\end{align}")).toBe("\\begin{align*} a \\tag{x}\\\\ b \\tag{a}\\end{align*}");
    expect(renderTex(TEX, true).ok).toBe(true);
  });

  it("leaves every other formula as it is", () => {
    for (const tex of ["x = 1", "\\begin{align*} x &= 1 \\end{align*}", "\\begin{aligned} x \\end{aligned}"]) {
      expect(isSubNumbered(tex), tex).toBe(false);
      expect(subNumbered(tex, "(2)")).toBe(tex);
    }
  });
});
