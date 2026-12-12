import { beforeAll, describe, expect, it } from "vitest";

import { lookUpDoi } from "./data";
import {
  asKind, asLevel, asSort, asSourceType, asStyle, composeCitation, composeStatement, composeTitlePage, countText, fieldsFor, inputFromLookup,
  loadTemplates, parseDoi, templateUnits, tidyBibliography,
} from "./model";

const book = { type: "knjiga" as const, authors: "Izmišljeni, Ivan", title: "Primjer knjige", year: "2020", publisher: "Izmišljena naklada", place: "Zagreb" };

describe("citation generator", () => {
  it("composes the four styles differently and gives the in-text form of author-year only", () => {
    const text = (s: "autor-godina" | "fusnota" | "ieee" | "vancouver") => composeCitation(book, s)!;
    const all = new Set(["autor-godina", "fusnota", "ieee", "vancouver"].map((s) => text(s as "ieee").citation));
    expect(all.size).toBe(4);
    expect(text("autor-godina").inText).toBe("(Izmišljeni, 2020)");
    expect(text("ieee").inText).toBe("");
  });
  it("asks for an author and a title instead of composing half a line", () => {
    expect(composeCitation({ type: "knjiga", authors: "  ", title: "Naslov" }, "ieee")).toBeNull();
    expect(composeCitation({ type: "knjiga", authors: "A, B" }, "ieee")).toBeNull();
    expect(composeCitation({ type: "knjiga", title: "Naslov" }, "ieee")).toBeNull();
  });
  it("composes a regulation or a web page without an author, but not without a title", () => {
    expect(composeCitation({ type: "propis", title: "Izmišljeni zakon", container: "Izmišljeni list", year: "2020" }, "autor-godina")!.citation).toContain("Izmišljeni zakon");
    expect(composeCitation({ type: "mrezni", title: "Izmišljena stranica", url: "https://example.org" }, "ieee")).not.toBeNull();
    expect(composeCitation({ type: "propis" }, "ieee")).toBeNull();
  });
  it("names what a source lacks", () => {
    expect(composeCitation({ type: "clanak", authors: "A, B", title: "T" }, "vancouver")!.missing.length).toBeGreaterThan(0);
  });
  it("offers other fields for other kinds of source, and falls back on bad values", () => {
    expect(fieldsFor("clanak")).toContain("volume");
    expect(fieldsFor("knjiga")).not.toContain("volume");
    expect([asStyle("x"), asSourceType("x"), asLevel("x"), asSort("x"), asKind("x")]).toEqual(["autor-godina", "knjiga", "seminar", "alphabetical", "Izjava o izvornosti"]);
  });
});

describe("DOI lookup", () => {
  it("reads a DOI as typed or as a link, and refuses anything else", () => {
    expect(parseDoi(" https://doi.org/10.1234/abc.5 ")).toBe("10.1234/abc.5");
    expect(parseDoi("doi: 10.1234/abc")).toBe("10.1234/abc");
    expect(parseDoi("nije doi")).toBeNull();
    expect(parseDoi("")).toBeNull();
  });
  it("turns the server's record into the form, keeping the DOI", () => {
    const input = inputFromLookup({ type: "article", title: "Članak", authors: [{ name: "Ivan Izmišljeni", family: "Izmišljeni", given: "Ivan" }, { name: "Ana Druga" }], year: 2021, journal: "Izmišljeni časopis", pages: "1-9" }, "10.1/x");
    expect(input).toMatchObject({ type: "clanak", authors: "Izmišljeni, Ivan; Ana Druga", container: "Izmišljeni časopis", year: "2021", doi: "10.1/x", pages: "1-9" });
  });
  const answer = (status: number, body: unknown) => (async () => ({ ok: status === 200, status, code: "x", body })) as never;
  it("sends only the DOI and names each way it can fail", async () => {
    let sent: unknown;
    const spy = (async (_op: string, req: { body: unknown }) => { sent = req.body; return { ok: true, status: 200, body: { source: null } }; }) as never;
    expect(await lookUpDoi("10.1234/abc", spy)).toEqual({ status: "not_found" });
    expect(sent).toEqual({ kind: "doi", identifier: "10.1234/abc" });
    expect(await lookUpDoi("ne", answer(200, {}))).toEqual({ status: "invalid" });
    expect(await lookUpDoi("10.1234/abc", answer(422, {}))).toEqual({ status: "invalid" });
    expect(await lookUpDoi("10.1234/abc", answer(429, {}))).toEqual({ status: "limited" });
    expect(await lookUpDoi("10.1234/abc", answer(503, {}))).toEqual({ status: "unavailable" });
    expect(await lookUpDoi("10.1234/abc", (async () => { throw new Error("net"); }) as never)).toEqual({ status: "offline" });
    const found = await lookUpDoi("10.1234/abc", answer(200, { source: { type: "book", title: "T", authors: [] } }));
    expect(found.status).toBe("found");
  });
});

describe("bibliography", () => {
  it("removes a duplicate, sorts, and does not tidy an empty input", () => {
    const result = tidyBibliography("Zeta, Z. (2019). Drugo.\nAlfa, A. (2020). Prvo.\nAlfa, A. (2020). Prvo.", "alphabetical")!;
    expect(result.inputCount).toBe(3);
    expect(result.duplicatesRemoved).toBe(1);
    expect(result.entries[0]!.text).toContain("Alfa");
    expect(tidyBibliography("  \n ", "alphabetical")).toBeNull();
  });
  it("keeps the typed order when asked", () => {
    expect(tidyBibliography("Zeta, Z. (2019). Drugo.\nAlfa, A. (2020). Prvo.", "appearance")!.entries[0]!.text).toContain("Zeta");
  });
});

describe("title page and statement", () => {
  beforeAll(async () => { expect(await loadTemplates()).toBe(true); });
  it("uses a faculty's template when there is one and the general layout when there is not", () => {
    const [unit] = templateUnits();
    expect(unit).toBeDefined();
    const input = { title: "Izmišljeni naslov", author: "Ivan Izmišljeni", workType: "Seminarski rad", place: "Zagreb", year: "2026" };
    const withTemplate = composeTitlePage(input, unit!.id, "seminar")!;
    const general = composeTitlePage(input, "", "seminar")!;
    expect(withTemplate.templateName).not.toBeNull();
    expect(general.provenance).toBe("generic");
    expect(general.templateName).toBeNull();
    expect(general.text).toContain("Izmišljeni naslov");
    expect(composeTitlePage({ title: " " }, "", "seminar")).toBeNull();
    expect(composeTitlePage(input, "nepostojeci-fakultet", "seminar")!.provenance).toBe("generic");
  });
  it("lists the faculties by name, alphabetically", () => {
    const names = templateUnits().map((u) => u.name);
    expect(names.length).toBeGreaterThan(5);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "hr")));
  });
  it("writes the statement with the typed heading and refuses one with no name", () => {
    const made = composeStatement({ heading: "Izjava o akademskoj čestitosti", author: "Ivan Izmišljeni", workType: "Završni rad", title: "Naslov", place: "Zagreb", date: "1. 1. 2026." })!;
    expect(made.model.heading).toBe("Izjava o akademskoj čestitosti");
    expect(made.text).toContain("Ivan Izmišljeni");
    expect(composeStatement({ author: "Ivan Izmišljeni", jmbag: "0000000000" })!.model.identifiers).toContain("0000000000");
    expect(composeStatement({ author: "  " })).toBeNull();
  });
});

describe("counter", () => {
  it("counts a card as 1800 characters with spaces and counts an empty text as nothing", () => {
    expect(countText("a".repeat(1800)).kartice).toBe(1);
    expect(countText("")).toMatchObject({ words: 0, kartice: 0 });
  });

  it("ignores a value typed for another source type once the type is changed", () => {
    const result = composeCitation({ type: "propis", title: "Izmišljeni zakon", authors: "Izmišljeni, Ivo", container: "Izmišljeni list", year: "2020" }, "autor-godina")!;
    expect(result.citation).not.toContain("Ivo");
    expect(result.inText).not.toContain("Ivo");
  });
});
