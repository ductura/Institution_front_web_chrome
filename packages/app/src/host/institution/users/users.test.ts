// ADM-KOR-1: the users read and the search and role filter, over a stub transport and invented people.
import { describe, expect, it, vi } from "vitest";

import { filterUsers, hasNoRole, matchesSearch, normalizeSearch, pageCount, readInstitutionUsers, ROLES, roleCounts, STATES, type InstitutionUser } from "./users";

const BASE = "https://ductura.example.invalid";
const id = (n: number) => `${String(n).repeat(8)}-1111-4111-8111-${String(n).repeat(12)}`;
const user = (n: number, name: InstitutionUser["name"], roles: InstitutionUser["roles"]): InstitutionUser =>
  ({ personId: id(n), name, roles, state: "active", lastSignInAt: null });
const ANA = user(1, { givenName: "Ana", familyName: "Čorić" }, ["student"]);
const IVO = user(2, { givenName: "Ivo", familyName: "Primjer" }, ["teacher", "admin"]);
const NONE = user(3, null, []);
const ALL = [ANA, IVO, NONE];
const reply = (status: number, body: unknown) => vi.fn(async (_url: URL | RequestInfo, _init?: RequestInit) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
const error = (code: string) => ({ error: code, code, messageKey: `errors.${code}`, status: 0 });

describe("readInstitutionUsers", () => {
  it("sends page, role and state and returns the page", async () => {
    const fetchImpl = reply(200, { users: [ANA], page: 2, total: 101 });
    const read = await readInstitutionUsers({ page: 2, role: "student", state: "active" }, { baseUrl: BASE, fetchImpl });
    expect(read).toEqual({ kind: "ok", value: { users: [ANA], page: 2, total: 101 } });
    const url = new URL(String(fetchImpl.mock.calls[0]![0]));
    expect(url.pathname).toBe("/api/v1/institution/users");
    expect(Object.fromEntries(url.searchParams)).toEqual({ page: "2", role: "student", state: "active" });
  });

  it("asks page 1 without a filter by default", async () => {
    const fetchImpl = reply(200, { users: [], page: 1, total: 0 });
    expect(await readInstitutionUsers({}, { baseUrl: BASE, fetchImpl })).toEqual({ kind: "ok", value: { users: [], page: 1, total: 0 } });
    expect(Object.fromEntries(new URL(String(fetchImpl.mock.calls[0]![0])).searchParams)).toEqual({ page: "1" });
  });

  it("maps 401, 403, 503 and a thrown transport", async () => {
    expect(await readInstitutionUsers({}, { baseUrl: BASE, fetchImpl: reply(401, error("unauthorized")) })).toEqual({ kind: "signedOut" });
    expect(await readInstitutionUsers({}, { baseUrl: BASE, fetchImpl: reply(403, error("forbidden")) })).toEqual({ kind: "denied" });
    expect(await readInstitutionUsers({}, { baseUrl: BASE, fetchImpl: reply(503, error("unavailable")) })).toEqual({ kind: "unavailable" });
    expect(await readInstitutionUsers({}, { baseUrl: BASE, fetchImpl: vi.fn(async () => { throw new Error("offline"); }) })).toEqual({ kind: "unavailable" });
  });

  it("tells too many requests from an unavailable server", async () => {
    expect(await readInstitutionUsers({}, { baseUrl: BASE, fetchImpl: reply(429, error("too_many_requests")) })).toEqual({ kind: "tooMany" });
  });

  it("refuses a bad page without calling and an answer for another page", async () => {
    const never = reply(200, { users: [], page: 1, total: 0 });
    expect(await readInstitutionUsers({ page: 0 }, { baseUrl: BASE, fetchImpl: never })).toEqual({ kind: "unavailable" });
    expect(await readInstitutionUsers({ page: 1.5 }, { baseUrl: BASE, fetchImpl: never })).toEqual({ kind: "unavailable" });
    expect(never).not.toHaveBeenCalled();
    expect(await readInstitutionUsers({ page: 2 }, { baseUrl: BASE, fetchImpl: reply(200, { users: [], page: 1, total: 0 }) })).toEqual({ kind: "unavailable" });
  });

  it("treats a body outside the contract as unavailable", async () => {
    expect(await readInstitutionUsers({}, { baseUrl: BASE, fetchImpl: reply(200, { users: [], page: 1, total: 0, extra: 1 }) })).toEqual({ kind: "unavailable" });
  });
});

describe("search and role filter", () => {
  it("normalizes case, diacritics and spaces", () => {
    expect(normalizeSearch("  ČORIĆ   Đuro ")).toBe("coric duro");
  });

  it("matches word starts in either order and ignores diacritics", () => {
    expect(matchesSearch(ANA, "coric")).toBe(true);
    expect(matchesSearch(ANA, "ČOR an")).toBe(true);
    expect(matchesSearch(ANA, "rić")).toBe(false);
    expect(matchesSearch(ANA, "ivo")).toBe(false);
  });

  it("keeps everyone for an empty query and never matches a nameless user to a word", () => {
    expect(filterUsers(ALL, "  ", null)).toEqual(ALL);
    expect(matchesSearch(NONE, "a")).toBe(false);
  });

  it("filters by role, a user with two roles matching each", () => {
    expect(filterUsers(ALL, "", "teacher")).toEqual([IVO]);
    expect(filterUsers(ALL, "", "admin")).toEqual([IVO]);
    expect(filterUsers(ALL, "", "network_engineer")).toEqual([]);
    expect(filterUsers(ALL, "ana", "teacher")).toEqual([]);
    expect(filterUsers(ALL, "ana", "student")).toEqual([ANA]);
  });

  it("counts roles and pages and flags users without a role", () => {
    expect(roleCounts(ALL)).toEqual({ admin: 1, network_engineer: 0, teacher: 1, student: 1 });
    expect(Object.keys(roleCounts(ALL))).toEqual([...ROLES]);
    expect(STATES).toEqual(["active", "pending", "left"]);
    expect(hasNoRole(NONE)).toBe(true);
    expect(hasNoRole(ANA)).toBe(false);
    expect([pageCount(0), pageCount(100), pageCount(101)]).toEqual([1, 1, 2]);
  });
});
