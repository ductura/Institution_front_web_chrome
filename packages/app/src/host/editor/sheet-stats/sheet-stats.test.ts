import { describe, expect, it } from "vitest";
import { formatCellRef, type Sheet, type SheetCell } from "../../../../../editor-core/src/sheet/index.ts";
import { importCsvText, isRefusal } from "../sheet-import/model";
import { readColumns, toDataset, type Column } from "./columns";
import { chiSquareUpperTail, logGamma, studentTTwoTailed } from "./distributions";
import { formatP, reportChiSquare, reportT } from "./report";
import { chiSquareTest, independentTTest, pairedTTest } from "./significance";

const column = (values: Column["values"]): Column => ({ name: "x", values, refs: values.map((_, i) => `A${i + 1}`) });

function sheetOf(rows: (string | number | null | { f: string })[][]): Sheet {
  const cells: Record<string, SheetCell> = {};
  rows.forEach((line, r) => line.forEach((v, c) => {
    if (v === null) return;
    cells[formatCellRef({ row: r + 1, column: c + 1 })] = typeof v === "object" ? { value: null, formula: v.f } : { value: v };
  }));
  return { id: "s", name: "List1", rows: 20, columns: 4, cells };
}

const read = (sheet: Sheet, chosen: number[]) => {
  const result = readColumns(sheet, chosen, true);
  if (!result.ok) throw new Error(result.code);
  return result.columns;
};

describe("tail probabilities against printed tables", () => {
  it("gives 0.05 at the critical values", () => {
    for (const [t, df] of [[12.7062, 1], [2.2281, 10], [2.0484, 28], [1.9840, 100]] as const) {
      expect(studentTTwoTailed(t, df)).toBeCloseTo(0.05, 4);
    }
    for (const [x, df] of [[3.8415, 1], [5.9915, 2], [18.307, 10], [124.342, 100]] as const) {
      expect(chiSquareUpperTail(x, df)).toBeCloseTo(0.05, 4);
    }
    expect(studentTTwoTailed(0, 5)).toBe(1);
    expect(chiSquareUpperTail(0, 3)).toBe(1);
    expect(studentTTwoTailed(50, 200)).toBeLessThan(1e-20);
  });
});

describe("reading columns from a sheet", () => {
  it("takes computed formulas, keeps an empty answer as missing and ignores unused rows", () => {
    const [name, score] = read(sheetOf([["skupina", "bodovi"], ["a", { f: "=1+2" }], ["b", null], [null, "  "], ["a", 4]]), [1, 2]);
    expect(name).toMatchObject({ name: "skupina", values: ["a", "b", null, "a"] });
    expect(score!.values).toEqual([3, null, null, 4]);
  });

  it("refuses a formula error with its cell and a column outside the sheet", () => {
    expect(readColumns(sheetOf([["x"], [{ f: "=1/0" }]]), [1], true)).toEqual({ ok: false, code: "formulaError", ref: "A2" });
    expect(readColumns(sheetOf([["x"]]), [9], true)).toEqual({ ok: false, code: "unknownColumn", ref: "9" });
  });

  it("hands the server analysis the same data set an uploaded CSV gives", () => {
    const parsed = toDataset(read(sheetOf([["grad; regija", "sati"], ['"Zg"', 1.5], ["Split", null]]), [1, 2]));
    expect(parsed).toEqual({
      ok: true,
      dataset: {
        columns: [{ name: "grad; regija", kind: "category" }, { name: "sati", kind: "numeric" }],
        rows: [['"Zg"', 1.5], ["Split", null]],
      },
    });
    expect(toDataset(read(sheetOf([["a", "a"], [1, 2]]), [1, 2]))).toMatchObject({ ok: false, errors: [{ code: "duplicateName" }] });
  });

  it("reads a survey CSV with decimal commas and empty cells all the way to a result", () => {
    const imported = importCsvText("skupina;ocjena\nA;1,0\nA;2,0\nA;3,0\nB;4,0\nB;5,0\nB;6,0\nB;\n");
    if (isRefusal(imported)) throw new Error(imported.kind);
    const sheet: Sheet = { id: "s", name: "List1", rows: imported.rows, columns: imported.columns, cells: { ...imported.cells } };
    const [group, score] = read(sheet, [1, 2]);
    const result = independentTTest(group!, score!);
    if (!result.ok) throw new Error(result.code);
    expect(result.missing).toBe(1);
    expect(reportT(result.student)).toBe("t(4)=-3,67; p=0,02");
  });
});

describe("t-tests", () => {
  it("computes Student and Welch for unequal groups", () => {
    const result = independentTTest(column(["a", "a", "a", "a", "b", "b", "b"]), column([2, 4, 6, 8, "1,0", 2, 3]));
    if (!result.ok) throw new Error(result.code);
    expect(result.groups.map((g) => [g.label, g.n, g.mean])).toEqual([["a", 4, 5], ["b", 3, 2]]);
    expect(result.student.df).toBe(5);
    expect(result.student.t).toBeCloseTo(1.8726, 4);
    expect(result.welch.t).toBeCloseTo(2.1213, 4);
    expect(result.welch.df).toBeCloseTo(4.0755, 4);
    expect(reportT(result.welch)).toBe("t(4,08)=2,12; p=0,10");
  });

  it("computes the paired test", () => {
    const result = pairedTTest(column([5, 7, 9, 11, null]), column([4, 5, 6, 7, 1]));
    if (!result.ok) throw new Error(result.code);
    expect(result).toMatchObject({ n: 4, missing: 1, df: 3, meanDifference: 2.5 });
    expect(result.t).toBeCloseTo(3.873, 3);
    expect(reportT(result)).toBe("t(3)=3,87; p=0,03");
  });

  it("refuses what it cannot test", () => {
    expect(independentTTest(column(["a", "b", "c"]), column([1, 2, 3]))).toEqual({ ok: false, code: "groups", found: 3 });
    expect(independentTTest(column(["a", "a", "b"]), column([1, 2, 3]))).toEqual({ ok: false, code: "tooFew" });
    expect(independentTTest(column(["a", "a", "b", "b"]), column([0.1, 0.1, 0.3, 0.3]))).toEqual({ ok: false, code: "noVariance" });
    expect(independentTTest(column(["a"]), column(["puno"]))).toEqual({ ok: false, code: "notNumber", ref: "A1" });
    // 1.1-1 and 2.1-2 differ only by floating noise: a constant difference, not a huge t.
    expect(pairedTTest(column([1.1, 2.1, 3.1]), column([1, 2, 3]))).toEqual({ ok: false, code: "noVariance" });
    expect(pairedTTest(column([1]), column([2]))).toEqual({ ok: false, code: "tooFew" });
  });
});

describe("chi-square", () => {
  it("builds the cross table and reports the small expected counts", () => {
    const sex = [...Array(10).fill("m"), ...Array(10).fill("z"), "m"];
    const answer = [...Array(8).fill("da"), ...Array(2).fill("ne"), ...Array(2).fill("da"), ...Array(8).fill("ne"), null];
    const result = chiSquareTest(column(sex), column(answer));
    if (!result.ok) throw new Error(result.code);
    expect(result).toMatchObject({ n: 20, missing: 1, df: 1, observed: [[8, 2], [2, 8]], smallExpected: 0 });
    expect(result.statistic).toBeCloseTo(7.2, 10);
    expect(reportChiSquare(result)).toBe("χ²(1, N=20)=7,20; p=0,007");
    expect(chiSquareTest(column(["a", "b"]), column(["x", "y"]))).toMatchObject({ smallExpected: 4 });
    expect(chiSquareTest(column(["a", "b"]), column(["x", "x"]))).toEqual({ ok: false, code: "groups", found: 1 });
  });
});

describe("p notation", () => {
  it("never rounds a value onto the 0,05 line with two decimals", () => {
    expect([0.0000001, 0.004, 0.046, 0.054, 0.04, 0.5, 1].map(formatP))
      .toEqual(["p<0,001", "p=0,004", "p=0,046", "p=0,054", "p=0,04", "p=0,50", "p=1,00"]);
  });
});

describe("log gamma", () => {
  it.each([
    [0.5, Math.log(Math.sqrt(Math.PI))],
    [1, 0],
    [1.5, Math.log(Math.sqrt(Math.PI) / 2)],
    [5, Math.log(24)],
    [10.5, Math.log(1133278.3889487855)],
    [100, 359.1342053695754],
  ])("matches the known value at %s", (x, expected) => {
    expect(Math.abs(logGamma(x) - expected)).toBeLessThan(1e-12);
  });
});
