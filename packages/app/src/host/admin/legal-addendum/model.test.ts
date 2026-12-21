import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { PAGES } from "../../../routes";
import { EMPTY_DRAFT, MAX_CHARACTERS, newestFirst, proposalOf, waits, type Draft } from "./model";

const draft = (over: Partial<Draft> = {}): Draft => ({ language: "hr", content: "Ogledni tekst dodatka.", day: "2027-01-15", ...over });

describe("a proposal from the draft", () => {
  it("starts at midnight in Zagreb, in winter and in summer time", () => {
    expect(proposalOf(draft())).toEqual({ proposal: { language: "hr", content: "Ogledni tekst dodatka.", effectiveAt: "2027-01-14T23:00:00.000Z" } });
    expect(proposalOf(draft({ day: "2027-07-01" }))).toMatchObject({ proposal: { effectiveAt: "2027-06-30T22:00:00.000Z" } });
  });
  it("sends the text exactly as written", () => {
    expect(proposalOf(draft({ content: "  Prvi red\n\n Drugi red \n" }))).toMatchObject({ proposal: { content: "  Prvi red\n\n Drugi red \n" } });
  });
  it("names everything that is missing", () => {
    expect(proposalOf(EMPTY_DRAFT)).toEqual({ problems: { language: "required", content: "required", day: "required" } });
    expect(proposalOf(draft({ content: " \n\t" }))).toEqual({ problems: { content: "required" } });
    expect(proposalOf(draft({ day: "2027-02-30" }))).toEqual({ problems: { day: "required" } });
  });
  it("counts UTF-16 units against the limit, as the server does", () => {
    expect(proposalOf(draft({ content: "😀".repeat(MAX_CHARACTERS / 2) }))).toHaveProperty("proposal");
    expect(proposalOf(draft({ content: `${"😀".repeat(MAX_CHARACTERS / 2)}a` }))).toEqual({ problems: { content: "tooLong" } });
    expect(proposalOf(draft({ content: "a".repeat(MAX_CHARACTERS) }))).toHaveProperty("proposal");
    expect(proposalOf(draft({ content: "a".repeat(MAX_CHARACTERS + 1) }))).toEqual({ problems: { content: "tooLong" } });
  });
});

it("a proposal waits only for its own language and only until the decision", () => {
  const versions = [{ language: "hr", status: "proposed" }, { language: "en", status: "rejected" }] as const;
  expect([waits(versions, "hr"), waits(versions, "en"), waits(versions, null)]).toEqual([true, false, false]);
});

it("the list goes by language with the newest version first, whatever order the server sends", () => {
  const rows = ([["en", 1], ["en", 2], ["hr", 1], ["hr", 2], ["hr", 10]] as const).map(([language, version]) => ({ language, version }));
  expect(newestFirst(rows).map((row) => `${row.language}${row.version}`)).toEqual(["hr10", "hr2", "hr1", "en2", "en1"]);
  expect(rows[0]).toEqual({ language: "en", version: 1 });
});

it("the route is the administrator's alone and has its page", () => {
  expect(PAGES.find((page) => page.path === "/ustanova/pravni-dodatak")).toMatchObject({ roles: ["admin"], label: "Pravni dodatak" });
  expect(existsSync(join(import.meta.dirname, "../../../../app/(host)/ustanova/pravni-dodatak/page.tsx"))).toBe(true);
});
