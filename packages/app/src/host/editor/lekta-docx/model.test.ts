import { describe, expect, it } from "vitest";
import type { LektaReport } from "../../../../../lekta/ductura/izvjestaj.mjs";
import { docxParagraphsOf, findingsOf, placesOf } from "./model";

const issue = (title: string, severity = "warning") => ({ severity, category: "c", title, detail: `${title} opis`, where: "" });

describe("findingsOf", () => {
  it("keeps every issue in Lekta's order and takes paragraphs only from the check's own details", () => {
    const heading = issue("Naslovi bez stila");
    const cite = issue("Navod bez literature", "error");
    const font = issue("Font");
    const report = {
      issues: [font, heading, cite],
      checks: [
        { id: "format.font.dominant", issue: font },
        { id: "structure.heading.word-styles", issue: heading },
        { id: "citation.author-year.missing-reference", issue: cite },
      ],
      details: {
        headingStructure: { candidates: [{ paragraphIndex: 7 }, { paragraphIndex: 3 }, { paragraphIndex: 7 }, { paragraphIndex: 0 }] },
        bibliographyStructure: { missingFromBibliography: [{ author: "Horvat", year: "2020", paragraphIndex: 5 }] },
        typographyStructure: { occurrences: [{ paragraphIndex: 9 }] },
      },
    } as unknown as LektaReport;
    const found = findingsOf(report);
    expect(found.map((f) => f.issue)).toEqual(report.issues);
    expect(found.map((f) => f.paragraphs)).toEqual([[], [3, 7], [5]]);
    expect(found.map((f) => f.severity)).toEqual(["warning", "warning", "error"]);
  });

  it("takes the paragraphs of the finding itself, else those its text names, except for formatting", () => {
    const listed = { ...issue("Popis"), paragraphs: [4, 2, 4, 0], detail: "odlomak 9" };
    const named = { ...issue("Opis"), detail: "odlomak 3: a; Odlomak 8" };
    const format = { ...issue("Font"), category: "formatting", detail: "odlomak 3" };
    const report = {
      issues: [listed, named, format],
      checks: [{ id: "structure.heading.word-styles", issue: listed }],
      details: { headingStructure: { candidates: [{ paragraphIndex: 7 }] } },
    } as unknown as LektaReport;
    expect(findingsOf(report).map((f) => f.paragraphs)).toEqual([[2, 4], [3, 8], []]);
  });

  it("shows a finding for the whole work when its check is unknown or its details are missing", () => {
    const a = issue("A");
    const report = { issues: [a], checks: [{ id: "structure.heading.word-styles", issue: a }], details: {} } as unknown as LektaReport;
    expect(findingsOf(report)[0]!.paragraphs).toEqual([]);
    expect(findingsOf({ issues: [a] } as unknown as LektaReport)[0]!.paragraphs).toEqual([]);
  });
});

describe("docxParagraphsOf", () => {
  it("reads Lekta's preview paragraphs and nothing else", () => {
    const report = { preview: { paragraphs: [{ index: 1, text: "Uvod" }, { index: "x" }, { index: 2, text: "" }] } } as unknown as LektaReport;
    expect(docxParagraphsOf(report)).toEqual([{ index: 1, text: "Uvod" }, { index: 2, text: "" }]);
    expect(docxParagraphsOf({} as LektaReport)).toEqual([]);
  });
});

describe("placesOf", () => {
  it("places paragraphs by their exact text, in order for repeated text", () => {
    const places = placesOf(
      [{ index: 1, text: "Naslov rada" }, { index: 2, text: "Uvod" }, { index: 3, text: " Isto  " }, { index: 4, text: "Isto" }],
      [{ pos: 0, text: "Uvod" }, { pos: 10, text: "Isto" }, { pos: 20, text: "Isto" }],
    );
    expect([...places]).toEqual([[2, 0], [3, 10], [4, 20]]);
  });

  it("does not place repeated text when the two sides have it a different number of times", () => {
    const places = placesOf([{ index: 1, text: "Isto" }, { index: 2, text: "Isto" }], [{ pos: 0, text: "Isto" }]);
    expect(places.size).toBe(0);
  });

  it("never places empty paragraphs", () => {
    expect(placesOf([{ index: 1, text: "  " }], [{ pos: 0, text: "" }]).size).toBe(0);
  });
});
