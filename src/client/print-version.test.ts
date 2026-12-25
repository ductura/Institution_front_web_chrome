// DAN-1684: the server names the version of its printing next to the citation style. An answer is checked exactly, so
// a client that did not know the field would lose the style and the format rules of every work. Contract vectors only.
import { describe, expect, it } from "vitest";

import { responseMatches } from "./api";
import vectors from "./migration-contract-vectors.generated.json";

type Entry = Record<string, unknown>;
const all = vectors as unknown as { route: string; response: { status: number; body: Entry } }[];
const ROUTES = [
  "student.assignment-format-rules-third.get",
  "teacher.work-citation-style-second.get",
  "student.assignment-submission-citation-styles.get",
  "teacher.work-submission-citation-styles.get",
];

/** An answer of the route with `extra` beside every citation style in it. */
function answer(route: string, extra: Entry): Entry {
  const { body } = all.find((v) => v.route === route && v.response.status === 200 && JSON.stringify(v.response.body).includes("citationStyle"))!.response;
  return Array.isArray(body.submissions) ? { submissions: (body.submissions as Entry[]).map((entry) => ({ ...entry, ...extra })) } : { ...body, ...extra };
}

describe.each(ROUTES)("the printing version in %s", (route) => {
  const takes = (extra: Entry) => responseMatches(route, 200, answer(route, extra), 1);

  it("takes a version, one that is not known, and an older server", () => {
    for (const extra of [{ printVersion: 1 }, { printVersion: 2 }, { printVersion: null }, {}]) expect(takes(extra), JSON.stringify(extra)).toBe(true);
  });

  it("refuses any other value, and still any other field", () => {
    for (const bad of [0, -1, 1.5, "1", false]) expect(takes({ printVersion: bad }), String(bad)).toBe(false);
    expect(takes({ printedVersion: 1 })).toBe(false);
  });
});
