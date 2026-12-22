import { expect, test } from "vitest";

import { DEFAULT_REGION, TIME_ZONES } from "../../settings/region/region";
import { institutionDay, spaced } from "./dates";
import { proposalOf } from "./model";

test("the dotted date is spaced and loses its leading zeros; other formats stay", () => {
  expect(spaced("05.10.2026.")).toBe("5.\u00a010.\u00a02026.");
  expect(spaced("15.01.2027.")).toBe("15.\u00a01.\u00a02027.");
  for (const other of ["2026-10-05", "05/10/2026", "5. listopada 2026."]) expect(spaced(other)).toBe(other);
});

test("the day that was asked for reads the same in every zone a person can choose", () => {
  for (const [day, shown] of [["2027-01-15", "15.\u00a01.\u00a02027."], ["2027-07-01", "1.\u00a07.\u00a02027."]] as const) {
    const asked = proposalOf({ language: "hr", content: "Ogledni tekst.", day });
    if (!("proposal" in asked)) throw new Error("no proposal");
    for (const timeZone of TIME_ZONES) expect(institutionDay(asked.proposal.effectiveAt, { ...DEFAULT_REGION, timeZone }), timeZone).toBe(shown);
  }
});

test("the day keeps the person's own date format", () => {
  expect(institutionDay("2027-01-14T23:00:00.000Z", { ...DEFAULT_REGION, timeZone: "Europe/London", dateFormat: "yyyy-mm-dd" })).toBe("2027-01-15");
});
