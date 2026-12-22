import { describe, expect, it } from "vitest";

import type { Institution, OnboardingEvent } from "./read";
import { EMPTY_DRAFT, invalidFields, newRef, onboardingOf, sortEvents, sortInstitutions } from "./view";

const inst = (over: Partial<Institution> = {}): Institution => ({ slug: "ogledna", displayName: "Ogledna ustanova", aaiHomeOrg: "ogledna.example.hr", studentSeats: 10, teacherSeats: 2, networkEngineerSeats: 1, institutionAdminSeats: 1, administrators: 0, branded: false, createdAt: "2026-12-01T08:00:00.000Z", ...over });
const ok = { ...EMPTY_DRAFT, slug: "ogledna", displayName: "Ogledna ustanova", aaiHomeOrg: "ogledna.example.hr", adminId: "admin-1@ogledna.example.hr" };

describe("stanje uvođenja", () => {
  it("računa korake iz onoga što poslužitelj navodi", () => {
    expect(onboardingOf(inst())).toEqual({ admin: false, branded: false, done: 1, total: 3 });
    expect(onboardingOf(inst({ administrators: 2 }))).toMatchObject({ admin: true, done: 2 });
    expect(onboardingOf(inst({ administrators: 1, branded: true }))).toMatchObject({ done: 3 });
  });
  it("najnovije prvo", () => {
    const a = inst({ slug: "aa", createdAt: "2026-12-01T00:00:00.000Z" });
    const b = inst({ slug: "bb", createdAt: "2026-12-05T00:00:00.000Z" });
    expect(sortInstitutions([a, b]).map((i) => i.slug)).toEqual(["bb", "aa"]);
    const e = (at: string): OnboardingEvent => ({ eventId: at, action: "created", slug: "aa", operatorId: "x", requestRef: "r", userId: null, at });
    expect(sortEvents([e("2026-12-01T00:00:00.000Z"), e("2026-12-02T00:00:00.000Z")])[0]!.at).toBe("2026-12-02T00:00:00.000Z");
  });
});

describe("provjera unosa čarobnjaka", () => {
  it("ispravni podaci prolaze sve korake", () => {
    for (const step of [0, 1, 2, 3] as const) expect(invalidFields(ok, step)).toEqual([]);
  });
  it("loša oznaka i naziv", () => {
    expect(invalidFields({ ...ok, slug: "A" }, 0)).toEqual(["slug"]);
    expect(invalidFields({ ...ok, slug: "x".repeat(33) }, 0)).toEqual(["slug"]);
    expect(invalidFields({ ...ok, slug: "Velika Slova" }, 0)).toEqual(["slug"]);
    expect(invalidFields({ ...ok, displayName: " razmak" }, 0)).toEqual(["displayName"]);
    expect(invalidFields({ ...ok, displayName: "" }, 0)).toEqual(["displayName"]);
    expect(invalidFields({ ...ok, displayName: "x".repeat(201) }, 0)).toEqual(["displayName"]);
  });
  it("naziv se broji u znakovima, pa je emoji jedan znak", () => {
    expect(invalidFields({ ...ok, displayName: "🏛".repeat(200) }, 0)).toEqual([]);
    expect(invalidFields({ ...ok, displayName: "🏛".repeat(201) }, 0)).toEqual(["displayName"]);
  });
  it("loša domena", () => {
    expect(invalidFields({ ...ok, aaiHomeOrg: "bezTocke" }, 0)).toEqual(["aaiHomeOrg"]);
    expect(invalidFields({ ...ok, aaiHomeOrg: "a..hr" }, 0)).toEqual(["aaiHomeOrg"]);
  });
  it("mjesta: cijeli broj od 0 do 1 000 000", () => {
    expect(invalidFields({ ...ok, studentSeats: "-1", teacherSeats: "1.5", networkEngineerSeats: "", institutionAdminSeats: "1000001" }, 1)).toEqual(["studentSeats", "teacherSeats", "networkEngineerSeats", "institutionAdminSeats"]);
    expect(invalidFields({ ...ok, studentSeats: "1000000", teacherSeats: "0" }, 1)).toEqual([]);
  });
  it("administrator: identifikator bez razmaka", () => {
    expect(invalidFields({ ...ok, adminId: "" }, 2)).toEqual(["adminId"]);
    expect(invalidFields({ ...ok, adminId: "a b" }, 2)).toEqual(["adminId"]);
    expect(invalidFields({ ...ok, adminId: "x".repeat(256) }, 2)).toEqual(["adminId"]);
  });
  it("znak je neobavezan, ali najviše 6 znakova", () => {
    expect(invalidFields({ ...ok, shortLabel: "" }, 3)).toEqual([]);
    expect(invalidFields({ ...ok, shortLabel: "SEDMERO7" }, 3)).toEqual(["shortLabel"]);
  });
  it("svaki korak dobiva svoju referencu", () => {
    expect(newRef("a")).not.toBe(newRef("a"));
    expect(newRef("created")).toMatch(/^web-created-[0-9a-f-]{36}$/);
  });
});
