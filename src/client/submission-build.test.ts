// R-189: the server names the version of the application that took a submission next to its citation style. An answer is
// checked exactly, so a client that did not know the fields would lose the style of every submission. Contract vectors only.
import { describe, expect, it } from "vitest";

import { responseMatches } from "./api";
import vectors from "./migration-contract-vectors.generated.json";

type Entry = Record<string, unknown>;
const all = vectors as unknown as { route: string; response: { status: number; body: { submissions?: Entry[] } } }[];
const ROUTES = ["student.assignment-submission-citation-styles.get", "teacher.work-submission-citation-styles.get"];
const SHA = "0123456789abcdef".repeat(4);

describe.each(ROUTES)("the application version in %s", (route) => {
  const submissions = all.find((v) => v.route === route && v.response.status === 200 && (v.response.body.submissions ?? []).length > 0)!.response.body.submissions!;
  const takes = (extra: Entry) => responseMatches(route, 200, { submissions: submissions.map((entry) => ({ ...entry, ...extra })) }, 1);

  it("takes a version, one that is not known, and an older server", () => {
    for (const extra of [{ apiVersion: "1.480.0", componentsSha256: SHA }, { apiVersion: "1.480.0", componentsSha256: null }, { apiVersion: null, componentsSha256: null }, {}])
      expect(takes(extra), JSON.stringify(extra)).toBe(true);
  });

  it("refuses any other value, and still any other field", () => {
    for (const bad of [1.48, "1.480", "v1.480.0", ""]) expect(takes({ apiVersion: bad }), String(bad)).toBe(false);
    for (const bad of [1, SHA.toUpperCase(), SHA.slice(1), ""]) expect(takes({ componentsSha256: bad }), String(bad)).toBe(false);
    expect(takes({ buildCommit: SHA })).toBe(false);
  });
});
