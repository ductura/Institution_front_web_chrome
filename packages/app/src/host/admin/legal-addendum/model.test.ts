import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { PAGES } from "../../../routes";
import { EMPTY_DRAFT, MAX_CHARACTERS, proposalOf, waits, type Draft } from "./model";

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
  it("counts characters, not UTF-16 units, against the limit", () => {
    expect(proposalOf(draft({ content: "😀".repeat(MAX_CHARACTERS) }))).toHaveProperty("proposal");
    expect(proposalOf(draft({ content: "a".repeat(MAX_CHARACTERS + 1) }))).toEqual({ problems: { content: "tooLong" } });
  });
});

it("a proposal waits only for its own language and only until the decision", () => {
  const versions = [{ language: "hr", status: "proposed" }, { language: "en", status: "rejected" }] as const;
  expect([waits(versions, "hr"), waits(versions, "en"), waits(versions, null)]).toEqual([true, false, false]);
});

it("the route is the administrator's alone and has its page", () => {
  expect(PAGES.find((page) => page.path === "/ustanova/pravni-dodatak")).toMatchObject({ roles: ["admin"], label: "Pravni dodatak" });
  expect(existsSync(join(import.meta.dirname, "../../../../app/(host)/ustanova/pravni-dodatak/page.tsx"))).toBe(true);
});
