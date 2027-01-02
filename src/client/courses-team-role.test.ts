// teacher.courses.get takes an optional courses[].teamRole, and per assignment an optional aiPolicy and aiLevelKey,
// and nothing else beyond the extract. Invented data only.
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

describe("teacher.courses.get, the AI rule of an assignment (OC-53)", () => {
  const assignment = (extra: object) =>
    matches({ assignments: [{ id, title: "Ogledni zadatak", workType: "essay", opensAt: "2027-01-01T12:00:00.000Z",
      dueAt: "2027-01-15T12:00:00.000Z", currentVersion: 1, enrolledStudents: 0, ...extra }] });
  const plain = assignment({});

  it.each([{ aiPolicy: "prohibited", aiLevelKey: "level-one" }, { aiPolicy: "encouraged", aiLevelKey: null }])("takes %o", (extra) => {
    expect(plain).toBe(true);
    expect(assignment(extra)).toBe(true);
  });

  it.each([{ aiPolicy: "free" }, { aiLevelKey: 1 }, { aiLevelKey: "Not A Key" }, { somethingElse: true }])("still refuses %o", (extra) => {
    expect(assignment(extra)).toBe(false);
  });
});
