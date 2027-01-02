// ED-NOV-08
import { describe, expect, it } from "vitest";

import { MEASUREMENT_HEADER, measurementWarnings } from "./measurement";
import { emptyTable } from "./table-commands";

const table = (...rows: string[][]) => [[...MEASUREMENT_HEADER], ...rows];

describe("measurementWarnings", () => {
  it("is silent where value and uncertainty agree or one is missing", () => {
    expect(measurementWarnings(table(["d", "12,30", "0,05", "mm"], ["t", "120", "±15", "s"], ["m", "4,2", "", "g"], ["x", "otprilike", "0,1", ""]))).toEqual([]);
  });
  it("names the row of an uncertainty that is too precise or written to another place", () => {
    expect(measurementWarnings(table(["d", "12,345", "0,123", "mm"], ["t", "12,3", "0,05", "s"]))).toEqual([
      "Redak 2: nesigurnost ima više od dvije značajne znamenke.",
      "Redak 3: vrijednost i nesigurnost nemaju isti broj decimala.",
    ]);
  });
  it("does not count the closing zeros of a whole number as precision", () => {
    const table = (u: string) => [[...MEASUREMENT_HEADER], ["masa", "12500", u, "g"]];
    expect(measurementWarnings(table("100"))).toEqual([]);
    expect(measurementWarnings(table("1000"))).toEqual([]);
    expect(measurementWarnings(table("123"))).toHaveLength(1);
  });

  it("leaves another table alone", () => {
    expect(measurementWarnings([["a", "b", "c", "d"], ["1", "1,2", "3", ""]])).toEqual([]);
  });
  it("is the header of the measurement template", () => {
    expect(emptyTable({ rows: 4, columns: 4, template: "measurement" })?.rows[0]).toEqual(MEASUREMENT_HEADER);
    expect(emptyTable({ rows: 4, columns: 3, template: "measurement" })).toBeNull();
  });
});
