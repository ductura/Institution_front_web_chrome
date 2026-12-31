import { describe, expect, it } from "vitest";

import { MAX_IMAGE_ALT_CODE_POINTS } from "../../../../../editor-core/src/document/document/schema";
import { linkedTableId } from "./chart-link";
import { tableHr as t } from "./messages.hr";
import { chartDrawing } from "./table-chart-kinds";

const drawing = (rows: string[][], kind: "scatter" | "pie", header = true) => {
  const out = chartDrawing(rows, header, kind);
  return "error" in out ? out.error : { description: out.description, note: out.note };
};

describe("the scatter chart of a table (ED-POB-140)", () => {
  it("takes the rows with both numbers and says how many it left out", () => {
    expect(drawing([["Sati", "Bodovi"], ["1,5", "40"], ["", "90"], ["3", "70"]], "scatter")).toEqual({
      description: `${t.chartScatterIntro} ${t.chartScatterSeries("Bodovi", 2, "1,5", "3", "40", "70")}`,
      note: t.chartOmitted(1),
    });
  });

  it("is not drawn without two complete points", () => {
    expect(drawing([["Grad", "Broj"], ["Osijek", "1"], ["Zadar", "2"]], "scatter")).toBe(t.chartNeedsPoints);
    expect(drawing([["x", "y"], ["1", "2"], ["2", ""]], "scatter")).toBe(t.chartNeedsPoints);
  });
});

describe("the pie chart of a table (ED-POB-140)", () => {
  it("describes the share of every row", () => {
    expect(drawing([["Grad", "Udio"], ["Osijek", "1"], ["Zadar", "3"]], "pie")).toEqual({
      description: `${t.chartPieIntro("Udio")} Osijek: 25 %. Zadar: 75 %.`, note: undefined,
    });
  });

  it("says why the data does not fit a circle, and in which row", () => {
    expect(drawing([["G", "A", "B"], ["x", "1", "2"]], "pie")).toBe(t.chartPieOneColumn);
    expect(drawing([["G", "A"], ["x", "1"], ["y", "-2"], ["z", "3"]], "pie")).toBe(t.chartPieRow(3));
    expect(drawing([["x", "1"], ["y", ""], ["z", "3"]], "pie", false)).toBe(t.chartPieRow(2));
    expect(drawing([["G", "A"], ["x", "0"]], "pie")).toBe(t.chartPieZero);
  });

  it("keeps a long description within the limit of the field", () => {
    const rows = [["G", "A"], ...Array.from({ length: 200 }, (_, i) => [`Skupina broj ${i}`, "1"])];
    const out = chartDrawing(rows, true, "pie");
    expect("description" in out && out.description.length).toBeLessThanOrEqual(MAX_IMAGE_ALT_CODE_POINTS);
  });
});

it("a picture drawn as points or as a circle stays bound to its table", () => {
  const tableId = "11111111-1111-4111-8111-111111111111";
  for (const kind of ["scatter", "pie"]) expect(linkedTableId({ kind, tableId, tableSha256: "a".repeat(64) })).toBe(tableId);
});
