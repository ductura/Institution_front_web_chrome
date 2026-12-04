// ED-CIJELI D19: "Kako mentor radi" reads the mentor's working style (mentorship.working-style.get). Invented ids only.
import { describe, expect, it } from "vitest";

import { mentorIdOf, workingStyleOf } from "./mentor-mount";

const A = "aaaaaaaa-0000-4000-8000-000000000001";
const M = "bbbbbbbb-0000-4000-8000-000000000002";

describe("working style of the mentor", () => {
  it("finds the mentor of this assignment, or none", () => {
    const read = { ok: true as const, body: { assignments: [{ id: A.toUpperCase(), mentor: { id: M } }, { id: "other", mentor: null }] } };
    expect(mentorIdOf(read, A)).toBe(M);
    expect(mentorIdOf(read, "other")).toBeNull();
    expect(mentorIdOf(read, undefined)).toBeNull();
    expect(mentorIdOf({ ok: false }, A)).toBeNull();
  });

  it("shows the written text, empty when not written yet, unavailable when the read fails", () => {
    expect(workingStyleOf({ ok: true, body: { text: "Odgovaram unutar dva dana." } })).toBe("Odgovaram unutar dva dana.");
    expect(workingStyleOf({ ok: true, body: { text: null } })).toBe("");
    expect(workingStyleOf({ ok: false })).toBeNull();
  });
});
