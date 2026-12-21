// LM-D7-WEB: one entry to a citation in the faculty's style, with Lekta's real specs. Invented people and works.
import type { SourceDraft } from "@ductura/ui";
import { describe, expect, it, vi } from "vitest";

import { LookupUnavailable, type SourceLookup } from "@/components/editor/sources/quick-source/lookup";

import { readEntry } from "./entry";
import { stylesOfProfile, type FacultyCitationStyle } from "./lekta-faculty-style.mjs";
import { formatForProfile, quickCitation } from "./quick-citation";
import { citationInputOf } from "./to-lekta";

const DOI = "10.1234/izmisljeno.2026.7";
const FPZG = { profileId: "fpzg-politologija-zavrsni", citationStyle: "fpzg" };
const article: SourceDraft = {
  type: "article", title: "Ogledni članak o čitanju naglas", year: 2021, journal: "Ogledni časopis",
  volume: "12", issue: "3", pages: "45-60", authors: [{ kind: "person", family: "Horvat", given: "Ivana" }],
};
const found: SourceLookup = async () => ({ status: "found", draft: article });
const never: SourceLookup = () => { throw new Error("nothing may be sent"); };

describe("readEntry", () => {
  it("tells identifiers, catalogue pages and references apart", () => {
    expect(readEntry(`https://doi.org/${DOI}`)).toEqual({ kind: "identifier", identifier: { kind: "doi", value: DOI } });
    expect(readEntry("978-3-16-148410-0")).toMatchObject({ kind: "identifier", identifier: { kind: "isbn" } });
    expect(readEntry("https://hrcak.srce.hr/000001")).toEqual({ kind: "catalogue-link", catalogue: "hrcak" });
    expect(readEntry("croris.hr/crosbi/publikacija/1")).toEqual({ kind: "catalogue-link", catalogue: "crosbi" });
    for (const bad of ["", "   ", "kompostiranje", "https://primjer.invalid/1", "https://hrcak.srce.hr.primjer.invalid/1", "constructor", "a ".repeat(1500)]) {
      expect(readEntry(bad)).toEqual({ kind: "invalid" });
    }
  });
});

describe("faculty styles", () => {
  it("offers Lekta's verified style of the profile's unit and nothing for an unknown profile", async () => {
    expect((await stylesOfProfile(FPZG.profileId)).map((s) => s.token)).toEqual(["fpzg"]);
    expect(await stylesOfProfile("nepostojeci-profil")).toEqual([]);
  });

  it("formats a looked-up record with it, with the DOI that was asked for", async () => {
    const lookup = vi.fn(found);
    const answer = await quickCitation(DOI, { lookup, faculty: FPZG });
    expect(lookup).toHaveBeenCalledWith({ kind: "doi", value: DOI });
    const [style] = await stylesOfProfile(FPZG.profileId);
    expect(answer).toMatchObject({ state: "found", draft: article });
    expect(answer.state === "found" && answer.formatted).toMatchObject({
      kind: "cited", citation: style!.format(citationInputOf(article, DOI)).citation, missing: [],
    });
    // The article's page range belongs to the reference, not to the in-text citation.
    expect(answer.state === "found" && answer.formatted).toMatchObject({
      citation: expect.stringContaining("45-60"), inText: "(Horvat, 2021)",
    });
  });

  it("keeps an organisation's name whole, commas included", async () => {
    for (const name of ["World Health Organization", "Ogledno vijeće za rad, sport; i mlade"]) {
      const formatted = await formatForProfile(
        citationInputOf({ type: "book", title: "Ogledno izvješće", year: 2020, place: "Zagreb", publisher: "Ogled", authors: [{ kind: "organization", name }] }),
        { faculty: FPZG },
      );
      expect(formatted.kind === "cited" && formatted.citation).toContain(name);
    }
  });

  it("reports a missing year", async () => {
    const formatted = await formatForProfile(citationInputOf({ ...article, year: undefined as unknown as number }), { faculty: FPZG });
    expect(formatted.kind === "cited" && formatted.missing).toContain("godina");
  });

  const style = (token: string): FacultyCitationStyle => ({ token, label: token, source: "izmišljeni izvor", format: () => ({ citation: token, inText: "", missing: [] }) });
  const two = async () => [style("apa7"), style("vancouver")];

  it("asks when several styles fit, and never swaps the named style for another", async () => {
    const input = citationInputOf(article);
    const faculty = { profileId: "p", citationStyle: null };
    expect(await formatForProfile(input, { faculty, styles: two })).toMatchObject({ kind: "choose", choices: [{ token: "apa7" }, { token: "vancouver" }] });
    expect(await formatForProfile(input, { faculty, picked: "vancouver", styles: two })).toMatchObject({ kind: "cited", citation: "vancouver" });
    expect(await formatForProfile(input, { faculty: { ...faculty, citationStyle: "harvard" }, styles: two })).toEqual({ kind: "no-faculty-style" });
    expect(await formatForProfile(input, { faculty: null, styles: two })).toEqual({ kind: "no-faculty-style" });
  });
});

describe("quickCitation without a lookup", () => {
  it("reads a pasted reference and sends nothing", async () => {
    const answer = await quickCitation("Horvat, I. (2021). Ogledni članak. Ogledni časopis, 12(3), 45-60.", { lookup: never, faculty: FPZG });
    expect(answer).toMatchObject({ state: "parsed", fields: { type: "clanak", year: "2021" }, formatted: { kind: "cited" } });
  });

  it("does not fetch a catalogue page or accept loose words", async () => {
    expect(await quickCitation("https://hrcak.srce.hr/000001", { lookup: never, faculty: FPZG })).toEqual({ state: "catalogue-link", catalogue: "hrcak" });
    expect(await quickCitation("nešto o kompostiranju", { lookup: never, faculty: FPZG })).toEqual({ state: "invalid" });
  });

  it("passes the lookup's failures through", async () => {
    expect(await quickCitation(DOI, { lookup: async () => ({ status: "not_found" }), faculty: FPZG })).toEqual({ state: "not_found" });
    expect(await quickCitation(DOI, { lookup: async () => { throw new LookupUnavailable(); }, faculty: FPZG })).toEqual({ state: "unavailable" });
  });
});
