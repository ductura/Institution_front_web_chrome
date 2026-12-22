import { describe, expect, it } from "vitest";

import { sectionLayout, type SectionRule } from "./section-layout";

describe("sectionLayout", () => {
  const rules: readonly SectionRule[] = [
    { headingId: "body", header: "Glavni dio", numbering: "decimal", restart: true },
    { headingId: "front", footer: "Rad", numbering: "roman" },
    { headingId: "appendix", footer: "", header: "Prilozi" },
  ];
  const defaults = { header: "Naslov", footer: "Autor" };
  const order = [["front"], [], ["body"], ["appendix"], []];

  it("inherits each band separately and keeps an explicitly empty footer", () => {
    const { pages, issues } = sectionLayout(order, rules, defaults);
    expect(issues).toEqual([]);
    expect(pages).toEqual([
      { headingId: "front", header: "Naslov", footer: "Rad", label: "I" },
      { headingId: "front", header: "Naslov", footer: "Rad", label: "II" },
      { headingId: "body", header: "Glavni dio", footer: "Rad", label: 1 },
      { headingId: "appendix", header: "Prilozi", footer: "", label: 2 },
      { headingId: "appendix", header: "Prilozi", footer: "", label: 3 },
    ]);
  });

  it("moves the restart with the heading and inherits in the new order, independent of rule order", () => {
    const moved = [["body"], [], ["front"], ["appendix"], []];
    const result = sectionLayout(moved, rules, defaults);
    expect(result).toEqual(sectionLayout(moved, [...rules].reverse(), defaults));
    expect(result.pages.map((p) => p.headingId)).toEqual(["body", "body", "front", "appendix", "appendix"]);
    expect(result.pages.map((p) => p.label)).toEqual([1, 2, "III", "IV", "V"]);
    expect(result.pages.map((p) => p.footer)).toEqual(["Autor", "Autor", "Rad", "", ""]);
    expect(result.pages[2]?.header).toBe("Glavni dio");
    const movedAgain = sectionLayout([["front"], ["appendix"], [], ["body"], []], rules);
    expect(movedAgain.pages.map((p) => p.label)).toEqual(["I", "II", "III", 1, 2]);
  });

  it("leaves a deleted rule available for undo without binding to a replacement heading", () => {
    const before = sectionLayout(order, rules, defaults);
    const deleted = sectionLayout([["front"], [], ["replacement"], ["appendix"], []], rules, defaults);
    expect(deleted.issues).toEqual([{ headingId: "body", reason: "missing-heading" }]);
    expect(deleted.pages[2]).toEqual({ headingId: "front", header: "Naslov", footer: "Rad", label: "III" });
    expect(sectionLayout(order, rules, defaults)).toEqual(before);
  });

  it.each([[["body"], ["body"]], [["body", "body"], []]].map((headings) => ({ headings })))(
    "ignores all occurrences of an ambiguous heading $headings", ({ headings }) => {
      const result = sectionLayout(headings, [{ headingId: "body", header: "X" }]);
      expect(result.issues).toEqual([{ headingId: "body", reason: "duplicate-heading" }]);
      expect(result.pages.every((page) => page.headingId === null && page.header === "")).toBe(true);
    },
  );

  it("does not bind empty IDs, duplicate definitions or conflicting starts to a page", () => {
    const { issues, pages } = sectionLayout([[null, " "], ["a"], ["b", "c"], ["d"]], [
      { headingId: " " }, { headingId: "a" }, { headingId: "a", restart: true },
      { headingId: "b" }, { headingId: "c" }, { headingId: "d", restart: true },
    ]);
    expect(issues).toEqual([
      { headingId: " ", reason: "missing-heading" }, { headingId: "a", reason: "duplicate-rule" },
      { headingId: "b", reason: "shared-page" }, { headingId: "c", reason: "shared-page" },
    ]);
    expect(pages.map((p) => p.headingId)).toEqual([null, null, null, "d"]);
    expect(pages.map((p) => p.label)).toEqual([1, 2, 3, 1]);
  });

  it("counts hidden pages and permits a later explicit restart", () => {
    const { pages } = sectionLayout([[], ["toc"], [], ["body"]], [
      { headingId: "toc", numbering: "roman" }, { headingId: "body", numbering: "decimal", restart: true },
    ], { numbering: "hidden" });
    expect(pages.map((p) => p.label)).toEqual([null, "II", "III", 1]);
    expect(sectionLayout([], [])).toEqual({ pages: [], issues: [] });
  });
});
