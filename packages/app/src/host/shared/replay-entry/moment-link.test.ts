import { describe, expect, it } from "vitest";

import { momentLink, momentRevision } from "./moment-link";

describe("EF-172: a question's place in the replay", () => {
  it("opens the replay at the revision the question names", () => {
    expect(momentLink(momentRevision({ atRevision: 12 }), "/r")).toBe("/r?iz=history&verzija=12");
  });
  it("offers nothing without a revision, with a wrong one or without a replay", () => {
    for (const question of [{}, { atRevision: null }, { atRevision: 0 }, { atRevision: "3" }]) expect(momentLink(momentRevision(question), "/r")).toBeNull();
    expect(momentLink(3, undefined)).toBeNull();
  });
});
