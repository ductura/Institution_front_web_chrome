// ED-POB-105: what is read on the device. Invented people, works and addresses.
import { describe, expect, it } from "vitest";

import { readLocally } from "./read-entry";

const horvat = { kind: "person", family: "Horvat", given: "I." };

describe("readLocally", () => {
  it("reads an article, a book and a chapter from a whole reference", async () => {
    expect(await readLocally("Horvat, I. (2021). Ogledni članak. Ogledni časopis, 12(3), 45-60.")).toEqual({ kind: "reference",
      draft: { type: "article", authors: [horvat], title: "Ogledni članak", year: 2021, journal: "Ogledni časopis", volume: "12", issue: "3", pages: "45-60" } });
    expect(await readLocally("Horvat, I. i Babić, M. (2019). Ogledna knjiga o tlu. Zagreb: Ogledna naklada.")).toMatchObject({
      draft: { type: "book", authors: [horvat, { family: "Babić", given: "M." }], title: "Ogledna knjiga o tlu", place: "Zagreb", publisher: "Ogledna naklada" } });
    expect(await readLocally("Horvat, Ivana, Babić, Marko (2020) Ogledno poglavlje. U: Perić, P. (ur.) Ogledni zbornik. Zagreb: Naklada, str. 10-20.")).toMatchObject({
      draft: { type: "chapter", authors: [{ family: "Horvat", given: "Ivana" }, { family: "Babić", given: "Marko" }],
        editors: [{ family: "Perić" }], bookTitle: "Ogledni zbornik", publisher: "Naklada", pages: "10-20" } });
  });

  it("reads an organisation's page and leaves the day of access to the student", async () => {
    expect(await readLocally("Ministarstvo ogleda (2020). Ogledno izvješće. https://primjer.invalid/a")).toMatchObject({
      draft: { type: "web", authors: [{ kind: "organization", name: "Ministarstvo ogleda" }], url: "https://primjer.invalid/a", accessed: "" } });
  });

  it("takes a page's address with today's date in Zagreb, not on the device's clock", async () => {
    expect(await readLocally(" https://primjer.invalid/clanak ", new Date("2026-01-04T23:30:00.000Z"))).toMatchObject({
      kind: "page", draft: { type: "web", url: "https://primjer.invalid/clanak", accessed: "2026-01-05", title: "" } });
  });

  it("leaves titles, sentences and identifiers to the lookup", async () => {
    for (const text of ["", "Kompostiranje u gradu, 1990 do 2000", "Prema Horvatu (2020) tlo je važno, ali ne uvijek.",
      "Povijest ogleda 1991", "ogledni naslov", "10.1234/izmisljeno.2026", "https://doi.org/10.1234/izmisljeno.2026", "978-3-16-148410-0"]) {
      expect(await readLocally(text), text).toBeNull();
    }
  });
});
