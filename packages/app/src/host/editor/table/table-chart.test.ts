import { describe, expect, it } from "vitest";

import { chartData } from "./table-chart";

describe("chart data from a table", () => {
  it("uses the first column as categories and interprets Croatian numbers", () => {
    expect(chartData([
      ["Grad", "Rezultat", "Saldo", "Napomena", ""],
      ["Šibenik", "1.240,50", "-1 500,3", "prvo", "7"],
      ["Zadar", "840", "-20", "", ""],
      ["Split", "", "42", "1", "9"],
    ], true)).toEqual({
      labels: ["Šibenik", "Zadar", "Split"],
      series: [
        { name: "Rezultat", values: [1240.5, 840, 0] },
        { name: "Saldo", values: [-1500.3, -20, 42] },
        { name: "Niz 4", values: [7, 0, 9] },
      ],
    });
  });

  it("includes the first row as data when the table has no header", () => {
    expect(chartData([["A", "1"], ["B", "0"]], false)).toEqual({
      labels: ["A", "B"], series: [{ name: "Stupac 2", values: [1, 0] }],
    });
  });

  it("counts only complete localized numbers towards a series", () => {
    expect(chartData([
      ["Oznaka", "Izmjereno", "Bilješka"],
      ["A", "1\u202f250,75", "2026-03-01"],
      ["B", "12 / 15", "12 / 15"],
      ["C", "+2.500,25", "10 pogreška"],
      ["D", "10 pogreška", "1.25,4"],
    ], true)).toEqual({
      labels: ["A", "B", "C", "D"],
      series: [{ name: "Izmjereno", values: [1250.75, 0, 2500.25, 0] }],
    });
  });

  it("requires a row and a column with enough finite numbers", () => {
    expect(chartData([], true)).toBeNull();
    expect(chartData([["Osoba", "Broj"]], true)).toBeNull();
    expect(chartData([["A", "nema"], ["B", "1e309"]], false)).toBeNull();
    expect(chartData([["A"], ["B"]], false)).toBeNull();
  });
});
