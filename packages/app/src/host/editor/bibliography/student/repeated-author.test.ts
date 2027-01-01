import { describe, expect, it } from "vitest";
import { citationStyleOf } from "../../citation-styles/catalog";
import { dashRepeatedAuthors, REPEATED_AUTHOR } from "./repeated-author";
import { styledLiterature } from "./styled-entries";

// Invented authors and works only.
const person = (family: string, given: string) => ({ kind: "person", family, given });
const book = (id: string, authors: unknown[], year: number, title: string) =>
  ({ id, type: "book", authors, year, title, place: "Zagreb", publisher: "Ogledna naklada" });
const sources = [
  book("z", [person("Žarić", "Ana")], 2001, "Zadnji primjer"),
  book("b2", [person("Ćosić", "Iva")], 2010, "Beta"),
  book("co", [person("Ćosić", "Iva"), person("Babić", "Ivo")], 1999, "Zajednički primjer"),
  book("b1", [person("Ćosić", "Iva")], 2010, "Alfa"),
  book("b0", [person("Ćosić", "Iva")], 2008, "Gama"),
  book("c", [person("Cvitić", "Ena")], 2020, "Primjer"),
];
const doc = {
  type: "doc", attrs: { sources },
  content: [{ type: "paragraph", content: sources.map((s) => ({ type: "citation", attrs: { sourceId: s.id, locator: null } })) }],
};
const listed = styledLiterature(doc, citationStyleOf("chicago")!);

describe("Chicago author-date list", () => {
  it("sorts in Croatian order, one author before co-authors, then by year and letter", () => {
    expect(listed.entries.map((e) => e.sourceId)).toEqual(["c", "b0", "b1", "b2", "co", "z"]);
    expect(listed.entries[2]!.text).toContain("(2010a)");
    expect(listed.entries[3]!.text).toContain("(2010b)");
  });

  it("dashes only the immediately repeated author and keeps the year and the rest", () => {
    const dashed = dashRepeatedAuthors(doc, listed);
    expect(dashed.map((e) => e.text.startsWith(REPEATED_AUTHOR))).toEqual([false, false, true, true, false, false]);
    expect(dashed[2]!.text).toBe(REPEATED_AUTHOR + listed.entries[2]!.text.slice(listed.entries[2]!.text.indexOf(" (2010a")));
    expect(dashed[4]!.text).toBe(listed.entries[4]!.text);
  });

  it("leaves the basic list as it is", () => {
    expect(dashRepeatedAuthors(doc, { entries: listed.entries, basic: true })).toEqual(listed.entries);
  });
});
