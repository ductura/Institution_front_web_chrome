// OC-7 (Ductus#2094): the server sends the rubric version with every grade. The answer is checked exactly, so a client
// that did not know the field would show neither the student nor the teacher the grade. Contract vectors only.
import { describe, expect, it } from "vitest";

import { responseMatches } from "./api";
import vectors from "./migration-contract-vectors.generated.json";

type Entry = Record<string, unknown>;
type Body = Record<string, Entry | Entry[] | boolean | null>;
const all = vectors as unknown as { route: string; name: string; response: { status: number; body: Body } }[];
const ROUTES = ["student.work-grade.get", "teacher.work-grade.get", "teacher.work-grade.put"];

/** A vector of the route that holds a grade, with `extra` in every entry of the answer. */
function answer(route: string, extra: Entry): Body {
  const body = all.find((v) => v.route === route && v.response.status === 200 && (v.response.body.history as Entry[]).length > 0)!.response.body;
  const add = (part: Body[string]): Body[string] =>
    Array.isArray(part) ? part.map((entry) => ({ ...entry, ...extra })) : typeof part === "object" && part !== null ? { ...part, ...extra } : part;
  return Object.fromEntries(Object.entries(body).map(([key, part]) => [key, add(part)]));
}

describe.each(ROUTES)("the rubric version of a grade in %s", (route) => {
  const takes = (extra: Entry) => responseMatches(route, 200, answer(route, extra), 1);

  it("takes a version, the default rubric, one that was not recorded, and an older server", () => {
    expect(takes({ rubricVersion: 3, justificationRubricVersion: 2 })).toBe(true);
    expect(takes({ rubricVersion: 0, justificationRubricVersion: 0 })).toBe(true);
    expect(takes({ rubricVersion: null, justificationRubricVersion: 1 })).toBe(true);
    expect(takes({})).toBe(true);
  });

  it("refuses any other value, and still any other field", () => {
    for (const bad of [-1, 1.5, "3", false]) expect(takes({ rubricVersion: bad }), String(bad)).toBe(false);
    expect(takes({ rubricCriteria: [] })).toBe(false);
  });
});
