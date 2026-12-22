import { describe, expect, it } from "vitest";

import { findForbiddenTerms } from "../../../../../../scripts/forbidden-terms/terms.ts";
import { agreement, materialsOf, MAX_FILE_BYTES, readExportFile } from "./agreement";
import { qualExportText as t } from "./messages.hr";
import type { QualExport } from "./model";

// Invented data only.
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const seg = (material: string, code: string, paragraph: number) => ({ material, code, paragraph, start: 0, end: 4, quote: "tekst", memo: null });
const mine: QualExport = {
  schema: "qualitative-export-v1",
  codebook: [{ code: id(1), name: "Rokovi", description: "" }, { code: id(2), name: "Mentor", description: "" }],
  segments: [seg(id(10), id(1), 0), seg(id(10), id(1), 2), seg(id(10), id(2), 3), seg(id(10), id(1), 2), seg(id(11), id(1), 0)],
  counts: [],
};
const theirs: QualExport = {
  schema: "qualitative-export-v1",
  codebook: [{ code: id(21), name: "rokovi ", description: "" }, { code: id(22), name: "Financije", description: "" }],
  segments: [seg(id(30), id(21), 0), seg(id(30), id(21), 5), seg(id(30), id(22), 3)],
  counts: [],
};

describe("coding agreement (STE-KOD-2)", () => {
  it("pairs codes by name and counts paragraphs both or only one marked", () => {
    const result = agreement({ data: mine, material: id(10) }, { data: theirs, material: id(30) });
    expect(result.codes).toEqual([
      { name: "Rokovi", both: 1, onlyMine: 1, onlyTheirs: 1, percent: 33.3 },
      { name: "Mentor", both: 0, onlyMine: 1, onlyTheirs: 0, percent: 0 },
      { name: "Financije", both: 0, onlyMine: 0, onlyTheirs: 1, percent: 0 },
    ]);
    expect(result).toMatchObject({ both: 1, onlyMine: 2, onlyTheirs: 2, percent: 20 });
  });

  it("compares only the chosen materials and says null when there is nothing to compare", () => {
    expect(agreement({ data: mine, material: id(11) }, { data: mine, material: id(11) })).toMatchObject({ both: 1, percent: 100 });
    expect(agreement({ data: mine, material: id(99) }, { data: theirs, material: id(98) })).toEqual({ both: 0, onlyMine: 0, onlyTheirs: 0, percent: null, codes: [] });
  });

  it("lists the materials of a file with their passages", () => {
    expect(materialsOf(mine)).toEqual([{ material: id(10), segments: 4 }, { material: id(11), segments: 1 }]);
  });

  it("reads only the export the server gives, never half of a file", () => {
    expect(readExportFile(JSON.stringify(theirs))).toEqual({ ok: true, data: theirs });
    expect(readExportFile("{ne")).toEqual({ ok: false, reason: "notJson" });
    expect(readExportFile(JSON.stringify({ ...theirs, schema: "drugo" }))).toEqual({ ok: false, reason: "notExport" });
    expect(readExportFile(JSON.stringify({ ...theirs, extra: 1 }))).toEqual({ ok: false, reason: "notExport" });
    expect(readExportFile(" ".repeat(MAX_FILE_BYTES + 1))).toEqual({ ok: false, reason: "tooBig" });
  });

  it("has Croatian text without forbidden terms", () => {
    expect(t.agreement.percent).toContain("{percent}");
    expect(findForbiddenTerms(JSON.stringify(t.agreement), "hr")).toEqual([]);
  });
});
