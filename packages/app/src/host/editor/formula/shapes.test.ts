// ED-FORMULA-PROZOR: shapes are written as LaTeX and read back into their fields (invented formulas only).
import { describe, expect, it } from "vitest";

import { READY_FORMULAS } from "./catalogue.ts";
import {
  ACCENTS, ARROWS, BRACKETS, FUNCTIONS, MATRIX_ENVS, SHAPE_IDS, buildShape, findShapes, shapeAtCaret, shapeKeys, type ShapeId, type ShapeOptions,
} from "./shapes.ts";

const yesNo = [true, false];
const SETTINGS: Partial<Record<ShapeId, ShapeOptions[]>> = {
  derivative: yesNo.flatMap((partial) => [1, 2, 3].map((order) => ({ partial, order }))),
  root: yesNo.map((degree) => ({ degree })),
  script: [{ sub: true, sup: true }, { sub: true, sup: false }, { sub: false, sup: true }],
  brackets: Object.keys(BRACKETS).map((kind) => ({ kind })),
  accent: ACCENTS.map((kind) => ({ kind })),
  func: FUNCTIONS.map((fn) => ({ fn })),
  sum: ["sum", "prod"].flatMap((kind) => yesNo.map((limits) => ({ kind, limits }))),
  integral: ["int", "iint", "iiint", "oint"].flatMap((kind) => yesNo.map((limits) => ({ kind, limits }))),
  matrix: MATRIX_ENVS.flatMap((env) => [[1, 1], [2, 3], [6, 6]].map(([rows, cols]) => ({ env, rows: rows!, cols: cols! }))),
  cases: yesNo.flatMap((conditions) => [1, 3].map((rows) => ({ rows, conditions }))),
  // With one row there is no place between rows, so words are a setting only from two rows on.
  aligned: [{ rows: 1, text: false }, { rows: 3, text: false }, { rows: 2, text: true }, { rows: 3, text: true }],
  calculation: yesNo.flatMap((numbers) => [1, 4].map((rows) => ({ rows, numbers }))),
  reaction: ARROWS.flatMap((arrow) => yesNo.map((over) => ({ arrow, over }))),
};

describe("shapes", () => {
  it.each(SHAPE_IDS)("%s is read back with every setting, empty and filled", (id) => {
    for (const opts of SETTINGS[id] ?? [{}]) {
      const keys = shapeKeys(id, opts);
      for (const filled of [false, true]) {
        const values = Object.fromEntries(keys.map((key, i) => [key, filled ? `a${i}` : ""]));
        const { tex, spans } = buildShape(id, opts, values);
        const [first] = findShapes(tex);
        expect(first, tex).toEqual({ id, opts, at: 0, end: tex.length, values, spans });
      }
    }
  });

  it("finds parts inside parts, outer first, and the innermost at a place", () => {
    const tex = "y = \\frac{\\sqrt{a}}{b}";
    const found = findShapes(tex);
    expect(found.map((s) => s.id)).toEqual(["fraction", "root"]);
    expect(shapeAtCaret(found, tex.indexOf("a}"))?.id).toBe("root");
    expect(shapeAtCaret(found, tex.indexOf("b}"))?.id).toBe("fraction");
    expect(shapeAtCaret(found, 0)).toBeNull();
  });

  it("a sum with an unbraced body gives fields for its limits only", () => {
    const [sum] = findShapes("\\sum_{i=1}^{n} x_i");
    expect(sum?.values).toEqual({ from: "i=1", to: "n" });
  });

  it("two powers side by side are both found; the braces of a command are not a power", () => {
    expect(findShapes("{a}^{2}{b}^{2}").map((s) => s.id)).toEqual(["script", "script"]);
    expect(findShapes("\\mathbf{x}^{2}")).toEqual([]);
  });

  it("a power behind a sign or behind another part keeps its fields", () => {
    for (const before of ["\\alpha ", "\\pm ", "\\cdot ", "\\frac{a}{b} "]) {
      expect(findShapes(`${before}{x}^{2}`).at(-1), before).toMatchObject({ id: "script", at: before.length, values: { base: "x", sup: "2" } });
    }
    for (const taken of ["\\mathrm {x}^{2}", "\\operatorname{f}^{2}", "\\overset{a}{b}^{2}", "\\dot{x}^{2}"]) {
      expect(findShapes(taken).map((s) => s.id), taken).not.toContain("script");
    }
  });

  it("an arrow the fields do not offer is never cut in half", () => {
    for (const body of ["A <-> B", "A <--> B", "A --> B", "A <-- B", "A <=>> B", "A <<=> B", "A <-> B -> C", "A ->[x][y] B"]) {
      const [found] = findShapes(`\\ce{${body}}`);
      expect(found, body).toMatchObject({ id: "substance", values: { body } });
    }
  });

  it("a place left empty in the text stays empty while another one is filled in", () => {
    for (const [tex, key, after] of [
      ["\\begin{pmatrix} 1 & \\\\ & 4 \\end{pmatrix}", "1x1", "\\begin{pmatrix}9&\\\\&4\\end{pmatrix}"],
      ["{}^{2}", "sup", "{}^{9}"],
      ["\\frac{\\mathrm{d}}{\\mathrm{d}x}", "var", "\\frac{\\mathrm{d}}{\\mathrm{d}9}"],
    ] as const) {
      const s = findShapes(tex)[0]!;
      expect(buildShape(s.id, s.opts, { ...s.values, [key]: "9" }, s.open).tex.replace(/\s/g, ""), tex).toBe(after);
    }
    expect(findShapes("\\frac{□}{b}")[0]!.open).toBeUndefined();
  });

  it("broken text gives no part and does not throw", () => {
    for (const tex of ["\\frac{1}{", "\\begin{pmatrix} 1 &", "\\left( x", "\\", "{", "}}", "\\sum_{", "\\ce{"]) expect(findShapes(tex)).toEqual([]);
  });

  it("every found part of a ready formula rebuilds to the same text", () => {
    for (const [name, tex] of READY_FORMULAS) for (const s of findShapes(tex)) {
      expect(buildShape(s.id, s.opts, s.values, s.open).tex.replace(/\s/g, ""), name).toBe(tex.slice(s.at, s.end).replace(/\s/g, ""));
    }
  });
});
