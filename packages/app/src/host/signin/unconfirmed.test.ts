import { describe, expect, it } from "vitest";

import { isUnconfirmed } from "./unconfirmed";

const session = (roles: string[], lists: { operator?: true; appAdmin?: true } = {}) => ({
  kind: "signedIn" as const,
  session: { role: null, roles, displayName: "Ogledna Osoba", institution: "Ogledni fakultet", institutionSlug: "ogledni", ...lists } as never,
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
  it("is not unconfirmed for the platform's operator or the application administrator without a role (ARH-B2)", () => {
    expect(isUnconfirmed(session([], { operator: true }))).toBe(false);
    expect(isUnconfirmed(session([], { appAdmin: true }))).toBe(false);
  });
});
