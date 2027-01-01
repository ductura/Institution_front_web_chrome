// @vitest-environment node
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

import { chartLink, linkedTableId, relinkedChart } from "./chart-link";
import type { ChartSource } from "../../../../../editor-core/src/document/document/schema";

const tableId = "00000000-0000-4000-8000-000000000001";
const rows = [["Dan", "Količina"], ["Četvrtak", "12,5"]];

describe("v5 chart source", () => {
  it("hashes only the canonical header and rows and keeps the selected kind separately", async () => {
    const expected = createHash("sha256").update('{"header":true,"rows":[["Dan","Količina"],["Četvrtak","12,5"]]}').digest("hex");
    const link = await chartLink("bar", tableId, true, rows);
    expect(link).toEqual({ kind: "bar", tableId, tableSha256: expected });
    expect(linkedTableId(link)).toBe(tableId);
    expect(await chartLink("line", tableId, true, rows)).toEqual({ ...link, kind: "line" });
    expect((await chartLink("bar", tableId, false, rows)).tableSha256).not.toBe(expected);
    expect((await chartLink("bar", tableId, true, [...rows, ["Petak", "1"]])).tableSha256).not.toBe(expected);
  });

  it("refuses an unlinked picture, an incomplete link and a non-canonical id", async () => {
    const link = { kind: "line", tableId, tableSha256: "a".repeat(64) };
    for (const bad of [null, undefined, "Tablica 1", { tableId }, { ...link, kind: "area" },
      { ...link, tableId: "1" }, { ...link, tableSha256: "x".repeat(64) }]) {
      expect(linkedTableId(bad)).toBeNull();
    }
    await expect(chartLink("line", "1", true, rows)).rejects.toThrow();
  });
});

describe("a redrawn chart", () => {
  const linked = tableId as ChartSource["tableId"];
  const was: ChartSource = { kind: "scatter", tableId: linked, tableSha256: "a".repeat(64), errorColumns: [2], regression: "linear" };
  const next: ChartSource = { kind: "scatter", tableId: linked, tableSha256: "b".repeat(64) };

  it("keeps the error columns and the regression it can have", () => {
    expect(relinkedChart(next, was, 3)).toEqual({ ...next, errorColumns: [2], regression: "linear" });
    expect(relinkedChart({ ...next, kind: "bar" }, was, 3)).toEqual({ ...next, kind: "bar", errorColumns: [2] });
    expect(relinkedChart({ ...next, kind: "pie" }, was, 3)).toEqual({ ...next, kind: "pie" });
  });

  it("drops a column the table no longer has, and everything of another table", () => {
    expect(relinkedChart(next, was, 2)).toEqual({ ...next, regression: "linear" });
    const other = { ...next, tableId: "00000000-0000-4000-8000-000000000002" as ChartSource["tableId"] };
    expect(relinkedChart(other, was, 3)).toEqual(other);
    expect(relinkedChart(next, null, 3)).toEqual(next);
  });
});
