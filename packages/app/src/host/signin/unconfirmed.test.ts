import { describe, expect, it } from "vitest";

import { isUnconfirmed } from "./unconfirmed";

const session = (roles: string[]) => ({
  kind: "signedIn" as const,
  session: { role: null, roles, displayName: "Ogledna Osoba", institution: "Ogledni fakultet", institutionSlug: "ogledni" } as never,
});

describe("ARH-B1a: a session without a confirmed role", () => {
  it("is unconfirmed when the server answers 200 with empty roles (after ARH-B1b)", () => {
    expect(isUnconfirmed(session([]))).toBe(true);
  });
  it("is unconfirmed when the server answers 403 (today)", () => {
    expect(isUnconfirmed({ kind: "unavailable", noRole: true })).toBe(true);
  });
  it("is not unconfirmed with any role, signed out or merely unavailable", () => {
    expect(isUnconfirmed(session(["student"]))).toBe(false);
    expect(isUnconfirmed(session(["network_engineer"]))).toBe(false);
    expect(isUnconfirmed({ kind: "signedOut" })).toBe(false);
    expect(isUnconfirmed({ kind: "unavailable" })).toBe(false);
  });
});
