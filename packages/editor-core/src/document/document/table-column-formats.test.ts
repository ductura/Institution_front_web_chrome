import { describe, expect, it } from "vitest";

import { fittingAttrs } from "../../editor/interop-v4";
import { withoutUnusedKeptAttrs } from "../../editor/kept-fields";
import { validateTableLook } from "./validate-table-look";
import type { ValidationError } from "./validate";

const codes = (raw: Record<string, unknown>) => {
  const errors: ValidationError[] = [];
  validateTableLook(raw, "t", [["a", "b"], ["1", "2"]], undefined, new Set(), errors);
  return errors.map((error) => error.code);
};

describe("number formats and slanted headings of a table", () => {
  it("accepts one format per column and a slanted heading row", () => {
    expect(codes({ header: true, columnFormats: ["", "eur"], slantedHeaders: true })).toEqual([]);
  });

  it("refuses the default written out, a wrong length and slant without a heading row", () => {
    for (const columnFormats of [["", ""], ["eur"], ["", "x"]]) {
      expect(codes({ columnFormats })).toEqual(["TABLE_COLUMN_FORMATS_INVALID"]);
    }
    for (const raw of [{ header: false, slantedHeaders: true }, { header: true, slantedHeaders: false }]) {
      expect(codes(raw)).toEqual(["TABLE_SLANTED_HEADERS_INVALID"]);
    }
  });

  it("drops what no longer fits the table", () => {
    const next = fittingAttrs({ rows: [["a"]], header: false, columnFormats: ["", "eur"], slantedHeaders: true });
    expect(next.columnFormats).toBeNull();
    expect(next.slantedHeaders).toBeNull();
  });

  it("leaves each unused field out of a removed range on its own", () => {
    const range = (attrs: object) => withoutUnusedKeptAttrs({ type: "table", attrs });
    expect(range({ columnFormats: null, slantedHeaders: null })).toEqual({ type: "table", attrs: {} });
    expect(range({ columnFormats: ["eur"], slantedHeaders: null })).toEqual({ type: "table", attrs: { columnFormats: ["eur"] } });
  });
});
