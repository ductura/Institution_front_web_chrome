// TEH-9: the place and the reason of a refused formula, as the student reads them.
import { describe, expect, it } from "vitest";

import { isPicturePaste, mathmlOf } from "./copy.ts";
import { problemSentence, texProblem } from "./tex-errors.ts";

const said = (tex: string) => { const problem = texProblem(tex, true); return problem && problemSentence(tex, problem); };

describe("texProblem", () => {
  it("is silent for a formula that draws", () => {
    for (const tex of ["", "\\frac{1}{2}", "\\ce{H2SO4}", "\\begin{pmatrix} 1 & 2 \\end{pmatrix}"]) expect(said(tex)).toBeNull();
  });
  it.each([
    ["\\frac{1}{", "Nedostaje zatvorena vitičasta zagrada }. Mjesto: kraj zapisa."],
    ["a} + b", "Jedna zatvorena vitičasta zagrada } je viška. Mjesto: 2. znak."],
    ["a + \\frc{1}", "Naredba \\frc ne postoji. Provjerite je li dobro napisana. Mjesto: 5. znak."],
    ["x^2^3", "Dvije potencije zaredom. Grupirajte ih vitičastim zagradama, npr. x^{a^b}. Mjesto: 4. znak."],
    ["\\left( a", "Nakon \\left nedostaje \\right. Mjesto: kraj zapisa."],
    ["\\begin{matrix} a \\end{pmatrix}", "\\begin{matrix} zatvoren je s \\end{pmatrix}. Imena moraju biti ista."],
  ])("%s", (tex, sentence) => { expect(said(tex)).toContain(sentence); });
  it("knows the macros of the work", () => {
    const macros = [{ name: "\\pola", args: 0, body: "\\frac{1}{2}" }];
    expect(texProblem("x=\\pola", true, macros)).toBeNull();
    expect(texProblem("x=\\pola", true)?.text).toContain("ne postoji");
  });
  it("refuses a link without naming a place", () => {
    expect(said("\\href{https://example.org}{x}")).toBe("Naredbe koje vode izvan rada, poput \\href, \\url i \\includegraphics, nisu dopuštene.");
  });
});

describe("copy", () => {
  it("gives MathML only of a formula that draws", () => {
    expect(mathmlOf("x^2", false)).toMatch(/^<math[\s\S]*<msup>[\s\S]*<\/math>$/u);
    expect(mathmlOf("\\frac{1}{", true)).toBeNull();
  });
  it("tells a pasted picture from pasted text", () => {
    const clipboard = (text: string, type: string) => ({ getData: () => text, files: [{ type }] }) as unknown as DataTransfer;
    expect(isPicturePaste(clipboard("", "image/png"))).toBe(true);
    expect(isPicturePaste(clipboard("x^2", "image/png"))).toBe(false);
    expect(isPicturePaste(clipboard("", "text/csv"))).toBe(false);
    expect(isPicturePaste(null)).toBe(false);
  });
});
