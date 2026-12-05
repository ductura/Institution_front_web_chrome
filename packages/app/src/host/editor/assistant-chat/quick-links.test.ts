import { describe, expect, it } from "vitest";

import { QUICK_PROMPTS, quickPromptsFor, withQuickPrompt } from "./quick-prompts";
import { searchLinks } from "./search-links";

describe("search links for literature search", () => {
  it("builds the three search URLs from the query", () => {
    const links = searchLinks("lučki gradovi & tranzicija");
    expect(links.map((l) => l.name)).toEqual(["Google Scholar", "Hrčak", "CROSBI"]);
    const q = encodeURIComponent("lučki gradovi & tranzicija");
    expect(links[0]!.href).toBe(`https://scholar.google.com/scholar?q=${q}`);
    expect(links[1]!.href).toBe(`https://www.google.com/search?q=site%3Ahrcak.srce.hr+${q}`);
    expect(links[2]!.href).toBe(`https://www.google.com/search?q=site%3Acroris.hr+${q}`);
  });

  it("uses only the first 120 characters of the question", () => {
    const links = searchLinks("a".repeat(200));
    expect(links[0]!.href.endsWith(`q=${"a".repeat(120)}`)).toBe(true);
  });

  it("never cuts a character outside the basic plane in half", () => {
    const links = searchLinks(`${"a".repeat(119)}📚 i dalje`);
    expect(links[0]!.href.endsWith(`q=${"a".repeat(119)}${encodeURIComponent("📚")}`)).toBe(true);
  });
});

describe("quick prompts", () => {
  it("keeps the prototype's map", () => {
    expect(QUICK_PROMPTS.pojam).toContain("Objasni kao studentu prve godine");
    expect(Object.keys(QUICK_PROMPTS)).toEqual(["pojam", "lekt", "lit", "prav", "brain", "prim"]);
  });

  it("offers chips for the purposes the app has that the prototype covers", () => {
    expect(quickPromptsFor("proofreading")).toEqual(QUICK_PROMPTS.lekt);
    expect(quickPromptsFor("literature_search")).toEqual(QUICK_PROMPTS.lit);
    expect(quickPromptsFor("translation")).toEqual([]);
  });

  it("fills an empty field, replaces another chip and appends to typed text", () => {
    expect(withQuickPrompt("", "Samo izvori na hrvatskom")).toBe("Samo izvori na hrvatskom");
    expect(withQuickPrompt("Radovi iz zadnjih deset godina", "Samo izvori na hrvatskom")).toBe("Samo izvori na hrvatskom");
    expect(withQuickPrompt("Moja tema", "Samo izvori na hrvatskom")).toBe("Moja tema\nSamo izvori na hrvatskom");
  });
});
