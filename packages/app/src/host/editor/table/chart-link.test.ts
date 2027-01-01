// @vitest-environment node
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

import { chartLink, linkedTableId } from "./chart-link";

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
