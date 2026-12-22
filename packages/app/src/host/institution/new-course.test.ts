// @vitest-environment jsdom
// FUN-KOPIJA-WEB-ADMIN: the rules of the "Novi kolegij" form and the one call that creates a course. Invented data only.
import { afterEach, describe, expect, it, vi } from "vitest";

import { academicYears, checkNewCourse, createCourse, formYears, nextYear, nextYearFields, type NewCourseFields } from "./new-course";
import type { InstitutionCourse } from "./reads";

const HOLDER = "33333333-3333-4333-8333-333333333333";
const OK: NewCourseFields = { name: "Ogledni seminar", academicYear: "2027/2028", aiPolicy: "encouraged", holderId: HOLDER, groups: "Grupa A\n Grupa B \n\n" };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

afterEach(() => vi.unstubAllGlobals());

describe("checkNewCourse", () => {
  it("trims the name and the groups and drops empty lines", () => {
    expect(checkNewCourse(OK)).toEqual({ ok: true, input: { name: "Ogledni seminar", academicYear: "2027/2028", aiPolicy: "encouraged", holderId: HOLDER, groups: ["Grupa A", "Grupa B"] } });
  });
  it("accepts no groups", () => {
    expect(checkNewCourse({ ...OK, groups: "" })).toMatchObject({ ok: true, input: { groups: [] } });
  });
  it("names the field of each fault", () => {
    const bad = checkNewCourse({ name: "  ", academicYear: "2027", aiPolicy: "x", holderId: "nope", groups: "A\na" });
    expect(bad).toEqual({ ok: false, errors: { name: "nameRequired", academicYear: "yearInvalid", aiPolicy: "policyInvalid", holderId: "holderRequired", groups: "groupDuplicate" } });
  });
  it("counts code points: 160 in the name and 80 in a group are allowed, one more is not", () => {
    expect(checkNewCourse({ ...OK, name: "😀".repeat(160) }).ok).toBe(true);
    expect(checkNewCourse({ ...OK, name: "a".repeat(161) })).toMatchObject({ errors: { name: "nameTooLong" } });
    expect(checkNewCourse({ ...OK, groups: "b".repeat(80) }).ok).toBe(true);
    expect(checkNewCourse({ ...OK, groups: "b".repeat(81) })).toMatchObject({ errors: { groups: "groupTooLong" } });
  });
  it("allows 20 groups and refuses 21", () => {
    const lines = (n: number) => Array.from({ length: n }, (_, i) => `Grupa ${i}`).join("\n");
    expect(checkNewCourse({ ...OK, groups: lines(20) }).ok).toBe(true);
    expect(checkNewCourse({ ...OK, groups: lines(21) })).toMatchObject({ errors: { groups: "groupsTooMany" } });
  });
});

describe("years", () => {
  it("adds one year, and only to two consecutive years", () => {
    expect(nextYear("2026/2027")).toBe("2027/2028");
    expect(nextYear("2026/2028")).toBeNull();
    expect(nextYear("2026")).toBeNull();
  });
  it.each(["UTC", "Europe/London", "Europe/Zagreb", "America/New_York", "Asia/Tokyo"])("turns the year at midnight in Zagreb on a device in %s", (zone) => {
    vi.stubEnv("TZ", zone);
    expect(academicYears(new Date("2026-09-30T21:59:59Z"))[0]).toBe("2025/2026"); // 30 September, 23:59
    expect(academicYears(new Date("2026-09-30T22:00:00Z"))[0]).toBe("2026/2027"); // 1 October, 00:00
    expect(academicYears(new Date("2026-12-31T23:30:00Z"))[0]).toBe("2026/2027"); // 1 January, 00:30
    vi.unstubAllEnvs();
  });
  it("offers the known, running and next years, newest first, once each", () => {
    expect(academicYears(new Date(2026, 10, 1))).toEqual(["2026/2027", "2027/2028"]);
    expect(formYears(["2026/2027", "2025/2026"], new Date(2026, 10, 1))).toEqual(["2027/2028", "2026/2027", "2025/2026"]);
    expect(formYears([], new Date(2026, 10, 1), ["2028/2029", "bad"])).toEqual(["2028/2029", "2027/2028", "2026/2027"]);
  });
});

describe("nextYearFields", () => {
  const course = {
    courseId: "11111111-1111-4111-8111-111111111111", name: "Ogledni seminar", students: 4, team: [],
    holder: { personId: HOLDER, name: null },
    groups: [{ groupId: "22222222-2222-4222-8222-222222222222", name: "Grupa A", students: 1, teachers: [] }, { groupId: "55555555-5555-4555-8555-555555555555", name: "Grupa B", students: 0, teachers: [] }],
  } as InstitutionCourse;
  it("copies name, holder and group names one year on, and no students", () => {
    expect(nextYearFields(course, "2026/2027")).toEqual({ name: "Ogledni seminar", academicYear: "2027/2028", aiPolicy: "prohibited", holderId: HOLDER, groups: "Grupa A\nGrupa B" });
  });
  it("leaves the holder empty for a course without one, and refuses a malformed year", () => {
    expect(nextYearFields({ ...course, holder: null }, "2026/2027")?.holderId).toBe("");
    expect(nextYearFields(course, "x")).toBeNull();
  });
});

describe("createCourse", () => {
  const stub = (status: number, body: unknown = {}) => {
    const fetch = vi.fn(async () => json(status, body));
    vi.stubGlobal("fetch", fetch);
    return fetch;
  };
  it("sends the checked body to the contract route and says it was created", async () => {
    const fetch = stub(200, { id: "66666666-6666-4666-8666-666666666666", groups: [] });
    expect(await createCourse(OK)).toEqual({ kind: "created", academicYear: "2027/2028", name: "Ogledni seminar" });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(new URL(url, "https://x.invalid").pathname).toBe("/api/v1/institution/admin/courses");
    expect(JSON.parse(String(init.body))).toEqual({ name: "Ogledni seminar", academicYear: "2027/2028", aiPolicy: "encouraged", holderId: HOLDER, groups: ["Grupa A", "Grupa B"] });
  });
  it("sends nothing for an input the contract would refuse", async () => {
    const fetch = stub(200);
    expect(await createCourse({ ...OK, name: "" })).toEqual({ kind: "invalid", errors: { name: "nameRequired" } });
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([[401, "unauthorized", "unauthorized"], [403, "forbidden", "forbidden"], [409, "conflict", "conflict"], [422, "invalid", "invalid_input"], [400, "invalid", "invalid_json"], [503, "unavailable", "unavailable"]] as const)("answers %i as %s", async (status, kind, code) => {
    stub(status, { error: code, code, messageKey: `errors.${code}`, status });
    expect((await createCourse(OK)).kind).toBe(kind);
  });
  it("does not call an answer created that does not name the course", async () => {
    stub(200, { id: "no", groups: [] });
    expect((await createCourse(OK)).kind).toBe("unavailable");
  });
  it("is unavailable when the request fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    expect((await createCourse(OK)).kind).toBe("unavailable");
  });
});
