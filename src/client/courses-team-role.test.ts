// teacher.courses.get takes an optional courses[].teamRole and nothing else beyond the extract. Invented data only.
import { describe, expect, it } from "vitest";

import { responseMatches } from "./api";

const id = "00000000-0000-4000-8000-000000000001";
const course = { id, name: "Ogledni kolegij", academicYear: "2026/2027", aiPolicy: "encouraged", assignments: [] };
const matches = (extra: object) => responseMatches("teacher.courses.get", 200, { courses: [{ ...course, ...extra }] }, 1);

describe("teacher.courses.get", () => {
  it.each([{}, { teamRole: "holder" }, { teamRole: "assistant" }, { teamRole: null }])("takes an answer with %o", (extra) => {
    expect(matches(extra)).toBe(true);
  });

  it.each([{ teamRole: "owner" }, { teamRole: 1 }, { somethingElse: true }])("still refuses %o", (extra) => {
    expect(matches(extra)).toBe(false);
  });
});
