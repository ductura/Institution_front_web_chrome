import { expect, test } from "vitest";

import type { FacultyRule, FacultyRules } from "../format-check/format-rules-port";
import { captionPlacesOf, USUAL_CAPTIONS } from "./caption-places";

const rule = (name: string, captionPosition: unknown, status: FacultyRule["status"] = "verified"): FacultyRule =>
  ({ ruleId: `ogledni--${name}`, label: "Ogledno pravilo", category: "elements", value: { captionPosition }, status });
const faculty = (...rules: FacultyRule[]): FacultyRules => ({ profileId: "ogledni", packageVersion: "1.0.0", citationStyle: null, rules });

test("a confirmed rule moves the titles", () => {
  expect(captionPlacesOf(faculty(rule("element-caption-rules", { table: "below", figure: "above" })))).toEqual({ table: "below", figure: "above", tableLines: "grid" });
  expect(captionPlacesOf(faculty(rule("element-caption-rules-table", { table: "below" })))).toEqual({ table: "below", figure: "below", tableLines: "grid" });
});

test("without one, or when two disagree, the titles stay in their usual places", () => {
  const below = rule("element-caption-rules", { table: "below" });
  for (const read of [null, faculty(), faculty({ ...below, status: "unverified" }), faculty(below, rule("element-caption-table", { table: "above" })),
    faculty({ ...below, ruleId: "drugi--element-caption-rules" }), faculty({ ...below, value: "ispod" })]) expect(captionPlacesOf(read)).toEqual(USUAL_CAPTIONS);
});

test("a table has a line around every cell unless the faculty asks for three", () => {
  expect(captionPlacesOf({ ...faculty(), tableLines: "three" })).toEqual({ ...USUAL_CAPTIONS, tableLines: "three" });
  expect(captionPlacesOf({ ...faculty(), tableLines: "grid" })).toEqual(USUAL_CAPTIONS);
});
