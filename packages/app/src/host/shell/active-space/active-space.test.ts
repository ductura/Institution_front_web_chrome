// ARH-B3 (O4): the active space of a person with more than one role.
import { describe, expect, it } from "vitest";

import { findForbiddenTerms } from "../../../../../../scripts/forbidden-terms/terms.ts";
import { resolve } from "../../../routes";
import { readSpace, SPACE_KEY, spaceForRoute, spacesOf, writeSpace } from "./active-space";
import { activeSpaceMessages } from "./messages.hr";

function memory() {
  const kept = new Map<string, string>();
  return { kept, getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) };
}

describe("spacesOf", () => {
  it("follows ROLE_ORDER and leaves out roles without a space", () => {
    expect(spacesOf(["teacher"])).toEqual(["teacher"]);
    expect(spacesOf(["institution_admin", "teacher", "student"])).toEqual(["admin", "teacher", "student"]);
    expect(spacesOf(["network_engineer"])).toEqual([]);
  });
});

describe("spaceForRoute", () => {
  const both = ["teacher", "student"] as const;
  const roles = ["teacher", "student"] as const;

  it("keeps the preferred space on its own pages and on pages every role opens", () => {
    expect(spaceForRoute("/nastavnik/brz-put", both, "teacher", roles)).toBe("teacher");
    expect(spaceForRoute("/profil", both, "student", roles)).toBe("student");
    expect(spaceForRoute("/", both, "student", roles)).toBe("student");
  });

  it("switches to another space of the person on a direct link to its page", () => {
    expect(spaceForRoute("/student/moji-radovi", both, "teacher", roles)).toBe("student");
    expect(spaceForRoute("/nastavnik/kalendar", both, "student", roles)).toBe("teacher");
  });

  it("switches on the faculty address of another space's home", () => {
    expect(spaceForRoute("/fakultet/ogledni-fakultet/student/moji-zadaci", both, "teacher", roles, "ogledni-fakultet")).toBe("student");
  });

  it("keeps refusing a page of a space the person does not have", () => {
    const space = spaceForRoute("/ustanova/pregled", both, "teacher", roles);
    expect(space).toBe("teacher");
    expect(resolve("/ustanova/pregled", space, [...roles]).kind).toBe("redirect");
  });

  it("has no space without a shell role", () => {
    expect(spaceForRoute("/student/moji-zadaci", [], null, ["network_engineer"])).toBeNull();
  });
});

describe("kept choice", () => {
  it("is kept per person under an opaque key and only while it is still theirs", () => {
    const store = memory();
    writeSpace("student.abc123", "student", store);
    expect([...store.kept.keys()]).toEqual([`${SPACE_KEY}:student.abc123`]);
    expect(readSpace("student.abc123", ["teacher", "student"], store)).toBe("student");
    expect(readSpace("teacher.other", ["teacher", "student"], store)).toBeNull();
    expect(readSpace("student.abc123", ["teacher"], store)).toBeNull();
  });

  it("survives a storage that throws", () => {
    const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("full"); } };
    expect(() => writeSpace("x", "teacher", broken)).not.toThrow();
    expect(readSpace("x", ["teacher"], broken)).toBeNull();
  });
});

describe("texts", () => {
  it("hold no forbidden term (Ductus PRODUCT §5)", () => {
    for (const value of Object.values(activeSpaceMessages)) expect(findForbiddenTerms(value, "hr")).toEqual([]);
  });
});
