import { describe, expect, it } from "vitest";

import { groupsOf } from "../rules/requirements-check/model";
import { checkKeywords } from "./keywords";
import { runCore } from "./report";
import type { CoreDoc } from "./types";

const doc = (...texts: string[]): CoreDoc => ({ blocks: texts.map((text, index) => ({ index, kind: "paragraph", text })), citations: [], sources: [] });
const ids = (d: CoreDoc) => checkKeywords(d).map((f) => f.id);

describe("ED-POB-23: advice on key words", () => {
  it("finds fewer than three and more than five, each language on its own", () => {
    expect(ids(doc("Ključne riječi: grad, voda", "Keywords: city, water"))).toEqual(["keywords-count-hr", "keywords-count-en"]);
    expect(ids(doc("Ključne riječi: a, b, c, d, e, f"))).toEqual(["keywords-count-hr"]);
  });

  it("finds a different number in Croatian and English", () => {
    const [finding] = checkKeywords(doc("Ključne riječi: grad, voda, zrak", "Key words: city, water, air, soil"));
    expect(finding).toMatchObject({ id: "keywords-mismatch", status: "info", values: { hr: 3, en: 4 }, block: 1 });
  });

  it("reads the words under a heading of their own", () => {
    expect(checkKeywords(doc("Ključne riječi", "grad, voda"))[0]).toMatchObject({ id: "keywords-count-hr", values: { n: 2 }, block: 1 });
  });

  it("says it is fine within the range, and nothing for a work without such a line", () => {
    expect(ids(doc("Ključne riječi: grad, voda, zrak", "Keywords: city, water, air"))).toEqual(["keywords-ok"]);
    expect(ids(doc("Rad o gradu."))).toEqual([]);
  });

  it("stands in the report as its own group, without a deviation", () => {
    const report = runCore(doc("Ključne riječi: grad"), { requiredSections: [], wordMin: null, wordMax: null });
    expect(report.findings.some((f) => f.area === "keywords")).toBe(true);
    expect(report.findings.filter((f) => f.area === "keywords" && f.status === "deviation")).toEqual([]);
    expect(groupsOf(report).find((g) => g.area === "keywords")?.lines[0]?.text)
      .toBe("Ključnih riječi na hrvatskom: 1. Uobičajeno ih je od 3 do 5, a vrijedi uputa vašeg studija.");
  });
});
