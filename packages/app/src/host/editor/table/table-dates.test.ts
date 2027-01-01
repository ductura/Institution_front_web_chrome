// PRAZ-33: timeline entries sort in the order of time.
import { describe, expect, it } from "vitest";

import { sortByColumn } from "./table-calc";
import { timelineDate } from "./table-dates";

const sorted = (dates: string[], down = false) => sortByColumn(
  { rows: [["Datum", "Događaj"], ...dates.map((date) => [date, date])], header: true, stripes: false, landscape: false },
  { row: 1, column: 0 }, { row: 1, column: 0, rowSpan: 1, columnSpan: 1 }, down,
)!.table.rows.slice(1).map((row) => row[0]);

describe("a timeline sorted by date", () => {
  const inOrder = [
    "5. st. pr. Kr.", "264.–146. pr. Kr.", "15. ožujka 44. pr. Kr.", "prosinac 44. pr. Kr.", "1. st.", "oko 800.",
    "19. stoljeće", "1848.", "1914.–1918.", "ožujak 1918.", "5. 3. 1918.", "29. listopada 1918.", "1991",
  ];

  it("follows time, across eras, months, spans and centuries", () => {
    expect(sorted([...inOrder].reverse())).toEqual(inOrder);
    expect(sorted(inOrder, true)).toEqual([...inOrder].reverse());
  });

  it("keeps empty dates last", () => {
    expect(sorted(["1991.", "", "44. pr. Kr."])).toEqual(["44. pr. Kr.", "1991.", ""]);
  });

  it.each([true, false])("keeps list numbering in number order (trailing dot: %s)", (dot) => {
    const numbers = ["1.1", "1.2", "2.1", "2.2", "3.1"].map((n) => (dot ? `${n}.` : n));
    expect(sorted(["2.1", "1.2", "1.1", "3.1", "2.2"].map((n) => (dot ? `${n}.` : n)))).toEqual(numbers);
  });

  it.each(["ožujak 1918.", "3. 1918.", "3. 476.", "3. 44. pr. Kr."])("still reads %s as a month and a year", (text) => {
    expect(timelineDate(text)).not.toBeNull();
  });

  it.each(["2.1.", "2.1", "1.12", "kasnije", "32. ožujka 1918.", "travanj", "1. 13. 1918.", "1848. – 1849. – 1850."])("does not read %s as a date", (text) => {
    expect(timelineDate(text)).toBeNull();
  });
});
