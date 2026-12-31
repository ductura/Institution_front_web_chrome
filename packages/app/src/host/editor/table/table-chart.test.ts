import { describe, expect, it } from "vitest";

import { tableHr as t } from "./messages.hr";
import { chartData, chartDescription, chartTable } from "./table-chart";

describe("chart data from a table", () => {
  it("uses the first column as categories and interprets Croatian numbers", () => {
    expect(chartData([
      ["Grad", "Rezultat", "Saldo", "Napomena", ""],
      ["Šibenik", "1.240,50", "-1 500,3", "prvo", "7"],
      ["Zadar", "840", "-20", "", ""],
      ["Split", "", "42", "1", "9"],
    ], true)).toEqual({
      xTitle: "Grad",
      labels: ["Šibenik", "Zadar", "Split"],
      series: [
        { name: "Rezultat", column: 2, trend: t.chartTrends.incomplete, values: [1240.5, 840, 0] },
        { name: "Saldo", column: 3, trend: t.chartTrends.rising, values: [-1500.3, -20, 42] },
        { name: "Niz 4", column: 5, trend: t.chartTrends.incomplete, values: [7, 0, 9] },
      ],
    });
  });

  it("includes the first row as data when the table has no header", () => {
    expect(chartData([["A", "1"], ["B", "0"]], false)).toEqual({
      labels: ["A", "B"], series: [{ name: "Stupac 2", column: 2, trend: t.chartTrends.falling, values: [1, 0] }],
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
      xTitle: "Oznaka", yTitle: "Izmjereno",
      labels: ["A", "B", "C", "D"],
      series: [{ name: "Izmjereno", column: 2, trend: t.chartTrends.incomplete, values: [1250.75, 0, 2500.25, 0] }],
    });
  });

  it("requires a row and a column with enough finite numbers", () => {
    expect(chartData([], true)).toBeNull();
    expect(chartData([["Osoba", "Broj"]], true)).toBeNull();
    expect(chartData([["A", "nema"], ["B", "1e309"]], false)).toBeNull();
    expect(chartData([["A"], ["B"]], false)).toBeNull();
  });
});

describe("axis titles from column headers (TEH-43)", () => {
  it("keeps the original units of the category and the only numeric column", () => {
    expect(chartData([[" Vrijeme (s) ", "Opis", " Brzina [m/s] "], ["1", "mirno", "2,5"]], true))
      .toMatchObject({ xTitle: "Vrijeme (s)", yTitle: "Brzina [m/s]" });
  });

  it("shares only a unit stated in every plotted column", () => {
    const data = (second: string) => chartData([["Dan", "Ulaz (kg)", second], ["Pon", "2", "3"]], true);
    expect(data("Izlaz [kg]")?.yTitle).toBe("kg");
    for (const other of ["Izlaz (g)", "Izlaz (kG)", "Izlaz", ""]) expect(data(other)?.yTitle).toBeUndefined();
  });

  it("does not mistake annotations for units or invent titles for empty headers", () => {
    expect(chartData([["", "A (procjena)", "B (procjena)"], ["1", "1", "2"]], true)?.yTitle).toBeUndefined();
    const empty = chartData([[" ", ""], ["A", "3"]], true);
    expect(empty?.xTitle).toBeUndefined();
    expect(empty?.yTitle).toBeUndefined();
  });
});

describe("chart descriptions in table order (TEH-46)", () => {
  it("distinguishes a reversal from a steady series, missing data and real zeros", () => {
    const data = chartData([
      ["Dan", "A", "B", "C", "D", "E"],
      ["Pon", "0", "-1", "2", "1", "5"],
      ["Uto", "0", "-2", "2", "4", ""],
      ["Sri", "1,5", "-3", "2", "2", "7"],
    ], true)!;
    expect(chartDescription(data)).toBe([
      t.chartTrendIntro, "Stupac 2: vrijednosti rastu, raspon od 0 do 1,5.", "Stupac 3: vrijednosti padaju, raspon od -3 do -1.",
      "Stupac 4: vrijednosti su jednake.", "Stupac 5: vrijednosti rastu i padaju, raspon od 1 do 4.", "Stupac 6: podaci su nepotpuni.",
    ].join(" "));
  });

  it("bounds the description and retains the original column after skipping non-numeric data", () => {
    const many = chartData([["A", ...Array<string>(40).fill("2")]], false)!;
    const short = chartData([["A", "tekst", "2"], ["B", "opis", "1"]], false)!;
    const description = chartDescription(many);
    expect(description.length).toBeLessThanOrEqual(500);
    expect(description.endsWith(t.chartTrendMore)).toBe(true);
    expect(chartDescription(short)).toContain("Stupac 3: vrijednosti padaju, raspon od 1 do 2.");
  });

  it("lists the same cells the chart was drawn from, with a gap left empty", () => {
    expect(chartTable([["Dan", "Bilješka", "Iznos (€)"], ["Pon", "a", "1.240,5"], ["Uto", "b", ""], ["Sri", "c", "7"]], true)).toEqual({
      head: ["Dan", "Iznos (€)"], body: [["Pon", "1.240,5"], ["Uto", ""], ["Sri", "7"]],
    });
    expect(chartTable([["a", "tekst"]], false)).toBeNull();
  });
});
