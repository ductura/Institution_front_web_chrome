import { describe, expect, it } from "vitest";

import { facultyInput, type FacultySource } from "./faculty-input";
import { FACULTY_STYLES, formatFacultyCitation } from "./faculty-styles";

// Sample sources: no real work or person.
const authors = [{ family: "Primjerić", given: "Ana" }, { family: "Uzorković", given: "Ivo" }];
const base = { title: "Ogledni naslov", authors, year: 2021 };
const sources: readonly FacultySource[] = [
  { ...base, type: "book", place: "Zagreb", publisher: "Naklada Primjer" },
  { ...base, type: "article", journal: "Časopis Primjer", volume: "4", issue: "2", pages: "10-20" },
  { ...base, type: "chapter", bookTitle: "Zbornik primjera", editors: [{ family: "Urednić", given: "Eva" }], place: "Split", publisher: "Primjer" },
  { ...base, type: "web", url: "https://example.org/a", accessed: "2026-07-02" },
  { ...base, type: "thesis", thesisKind: "graduate", institution: "Primjerni fakultet", place: "Rijeka" },
  { ...base, type: "legislation", authors: [], gazette: "Narodne novine", gazetteIssue: "1/21" },
];

describe("facultyInput", () => {
  it("writes authors, editors and dates the way the styles read them", () => {
    expect(facultyInput(sources[2]!)?.input).toMatchObject({
      type: "poglavlje", authors: "Primjerić, Ana; Uzorković, Ivo", editor: "Eva Urednić", container: "Zbornik primjera", year: "2021",
    });
    expect(facultyInput(sources[3]!)?.input).toMatchObject({ type: "mrezni", accessed: "2. 7. 2026." });
    expect(facultyInput(sources[4]!)?.input).toMatchObject({ type: "zavrsni", workKind: "diplomski rad" });
    expect(facultyInput(sources[5]!)?.input).toMatchObject({ type: "propis", container: "Narodne novine", issue: "1/21" });
  });

  it("keeps an institution whole and a surname without a given name as a surname", () => {
    const input = facultyInput({ type: "book", title: "N", authors: [{ kind: "organization", name: "Primjer; {zavod}" }, { family: "van Primjer" }] });
    expect(input?.input.authors).toBe("{Primjer zavod}; van Primjer,");
  });

  it("leaves an absent field absent and lists what has no place", () => {
    expect(facultyInput({ type: "book", title: "N" })).toEqual({ input: { type: "knjiga", title: "N" }, unprinted: [] });
    expect(facultyInput({ type: "book", title: "N", edition: "2.", translator: [{ family: "P" }], isbn: "" })?.unprinted)
      .toEqual(["edition", "translator"]);
  });

  it("gives nothing for a type without a faculty template", () => {
    for (const type of ["caseLaw", "archival", "standard", "patent", "dataset", "software", "interview", "artwork", "audiovisual", "constructor"]) {
      expect(facultyInput({ type, title: "N" }), type).toBeNull();
    }
  });

  it("is printed by every faculty style", () => {
    for (const style of FACULTY_STYLES) {
      for (const source of sources) {
        const { citation } = formatFacultyCitation(style, facultyInput(source)!.input);
        // A faculty's own template may print little (VVG: a web page is its address and date), so only that it prints.
        expect(citation.length, `${style.id} ${source.type}`).toBeGreaterThan(10);
        expect(citation, `${style.id} ${source.type}`).not.toMatch(/undefined|\{|\}/);
      }
    }
  });
});
