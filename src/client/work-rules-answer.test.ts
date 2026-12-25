import { expect, it } from "vitest";
import { responseMatches } from "./api";

// FAK-3-SRV, part 3: the answer with where the rules of a work come from, and the one of the server before it.
const old = { mode: "unit", profileId: null };
const inForce = { profileId: "fsb-diplomski", source: "faculty", reason: null, confirmed: true, offered: ["fsb-diplomski"] };
const now = { ...old, inForce, mayChoose: true, submitted: null };
const accepts = (body: object, id = "student.work-rules.get") => responseMatches(id, 200, body, JSON.stringify(body).length);

it("reads the answer of the server before and after", () => {
  expect(accepts(old)).toBe(true);
  expect(accepts(now)).toBe(true);
  expect(accepts({ ...now, inForce: { profileId: null, source: "none", reason: "offered", confirmed: null, offered: [] } })).toBe(true);
  expect(accepts({ ...now, submitted: { source: null, reason: "not_computed" } })).toBe(true);
});

it("keeps the answer closed", () => {
  expect(accepts({ ...now, chosenBy: "somebody" })).toBe(false);
  expect(accepts({ ...now, inForce: { ...inForce, source: "teacher" } })).toBe(false);
  expect(accepts({ ...now, inForce: { ...inForce, reason: "not_computed" } })).toBe(false);
  expect(accepts({ ...now, inForce: { ...inForce, offered: ["Not An Id"] } })).toBe(false);
  expect(accepts(now, "student.work-rules.put")).toBe(false);
});
