import { expect, it } from "vitest";

import { findForbiddenTerms } from "../../../../../../scripts/forbidden-terms/terms.ts";
import { guideMessages } from "./messages.hr";
import { guideGroups } from "./view";

it("MI-UPUTE: the handbook has the three parts, each with sections that have steps and unique ids", () => {
  const groups = guideGroups();
  expect(groups.map((g) => g.id)).toEqual(["pages", "faults", "escalations"]);
  const ids = groups.flatMap((g) => g.sections.map((s) => s.id));
  expect(new Set(ids).size).toBe(ids.length);
  for (const section of groups.flatMap((g) => g.sections)) expect(section.steps.length).toBeGreaterThan(0);
});

it("MI-UPUTE: it describes every page of the operator's bar", () => {
  const ids = guideMessages.pages.map((p) => p.id);
  for (const id of ["mjerila-pilota", "stanje-sustava", "dogadaji", "aktivne-sesije", "sigurnosni-kljuc"]) expect(ids).toContain(id);
});

it("MI-UPUTE: the text holds no forbidden term and promises no names", () => {
  expect(findForbiddenTerms(JSON.stringify(guideMessages), "hr")).toEqual([]);
});
