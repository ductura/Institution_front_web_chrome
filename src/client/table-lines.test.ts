// TABLICA-WORD-SRV: the server says beside the faculty's rules which lines a table has. An answer is checked exactly,
// so a client that did not know the field would lose the format rules of every work. Contract vectors only.
import { describe, expect, it } from "vitest";

import { responseMatches } from "./api";
import vectors from "./migration-contract-vectors.generated.json";

type Entry = Record<string, unknown>;
const all = vectors as unknown as { route: string; response: { status: number; body: Entry } }[];

describe.each(["student.assignment-format-rules.get", "student.assignment-format-rules-third.get"])("the lines of a table in %s", (route) => {
  const { body } = all.find((v) => v.route === route && v.response.status === 200)!.response;
  const faculty = { profileId: "demo-profil", packageVersion: "1.0.0", citationStyle: null, rules: [] };
  const takes = (extra: Entry) => responseMatches(route, 200, { ...body, facultyRules: { ...faculty, ...extra } }, 1);

  it("takes a grid, three lines, and an older server", () => {
    for (const extra of [{ tableLines: "grid" }, { tableLines: "three" }, {}]) expect(takes(extra), JSON.stringify(extra)).toBe(true);
  });

  it("refuses any other value, and still any other field", () => {
    for (const bad of ["two", "", null, 3, true]) expect(takes({ tableLines: bad }), String(bad)).toBe(false);
    expect(takes({ tableLine: "grid" })).toBe(false);
  });
});
