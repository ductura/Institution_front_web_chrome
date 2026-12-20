import { describe, expect, it } from "vitest";

import { existenceQuery, queryKey } from "./query";

const person = (family: string, given: string) => ({ kind: "person", family, given });

describe("existenceQuery", () => {
  it("asks by title, authors, year and journal for an article", () => {
    expect(existenceQuery({
      id: "s1", type: "article", year: 2021, title: "  Ogledni   naslov o žabama ",
      authors: [person("Horvat", "Ana"), person("Kovač", ""), { kind: "organization", name: "Ogledni zavod", acronym: "OZ" }],
      journal: "Ogledni časopis", volume: "3",
    })).toEqual({ title: "Ogledni naslov o žabama", authors: "Horvat, Ana; Kovač; Ogledni zavod", year: "2021", container: "Ogledni časopis" });
  });

  it("takes the book of a chapter as its container and leaves a book without one", () => {
    expect(existenceQuery({ type: "chapter", title: "Poglavlje", year: 2019, authors: [], bookTitle: "Zbornik o šumama" }))
      .toEqual({ title: "Poglavlje", year: "2019", container: "Zbornik o šumama" });
    expect(existenceQuery({ type: "book", title: "Knjiga", year: 2019, authors: [], publisher: "Nakladnik" }))
      .toEqual({ title: "Knjiga", year: "2019" });
  });

  it("asks nothing for a web page or a source without a title", () => {
    expect(existenceQuery({ type: "web", title: "Stranica", year: 2024, url: "https://example.org" })).toBeNull();
    expect(existenceQuery({ type: "book", title: "   ", year: 2024 })).toBeNull();
    expect(existenceQuery({ type: "book", year: 2024 })).toBeNull();
  });

  it("keeps every field within the limits of the route", () => {
    const many = Array.from({ length: 80 }, (_, i) => person(`Prezimeduže${i}`, "Ime"));
    const q = existenceQuery({ type: "article", title: "n".repeat(1200), year: 12345, authors: many, journal: "č".repeat(600) })!;
    expect(q.title).toHaveLength(1000);
    expect(q.container).toHaveLength(500);
    expect(q.year).toBeUndefined();
    expect(q.authors!.length).toBeLessThanOrEqual(1000);
    expect(q.authors!.endsWith("Ime")).toBe(true);
  });

  it("gives one key per distinct query", () => {
    const a = existenceQuery({ type: "book", title: "Knjiga", year: 2019, authors: [person("Horvat", "Ana")] })!;
    const b = existenceQuery({ type: "book", title: " Knjiga ", year: 2019, authors: [person("Horvat", "Ana")] })!;
    const c = existenceQuery({ type: "book", title: "Knjiga", year: 2020, authors: [person("Horvat", "Ana")] })!;
    expect(queryKey(a)).toBe(queryKey(b));
    expect(queryKey(a)).not.toBe(queryKey(c));
  });
});
