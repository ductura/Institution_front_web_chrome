// @vitest-environment jsdom
// STE-RAD-1, STE-KOL-2: what the student's own marks keep, and that they leave with the person at sign-out.
import { afterEach, expect, it } from "vitest";
import { isKept, isPersonalNote } from "../../../../../../src/client/device-forget";
import { addTag, MAX_TAGS, ownColors, parseMarks, removeTag, setColor, STUDY_MARKS_KEY, toggleStar } from "./study-marks";

afterEach(() => localStorage.clear());
const stored = () => parseMarks(localStorage.getItem(STUDY_MARKS_KEY));

it("is one of the person's own notes, put aside at sign-out", () => {
  expect(isPersonalNote(STUDY_MARKS_KEY)).toBe(true);
  expect(isKept(STUDY_MARKS_KEY)).toBe(false);
});

it("keeps tags trimmed, unique and bounded, and the star and colour of a course", () => {
  addTag("w1", "  hitno  ");
  addTag("w1", "Hitno");
  addTag("w1", " ");
  expect(stored().tags).toEqual({ w1: ["hitno"] });
  for (let i = 0; i < 20; i += 1) addTag("w1", `o${i}`);
  expect(stored().tags.w1).toHaveLength(MAX_TAGS);
  removeTag("w1", "hitno");
  expect(stored().tags.w1).not.toContain("hitno");
  toggleStar("c1");
  setColor("c1", 3);
  expect(stored()).toMatchObject({ stars: ["c1"], colors: { c1: 3 } });
  expect(ownColors(new Map([["Kolegij", 0]]), [{ id: "c1", name: "Kolegij" }], stored()).get("Kolegij")).toBe(3);
  toggleStar("c1");
  setColor("c1", null);
  expect(stored()).toMatchObject({ stars: [], colors: {} });
});

it("drops what it did not write", () => {
  expect(parseMarks("nije json")).toEqual({ tags: {}, stars: [], colors: {} });
  expect(parseMarks(JSON.stringify({ tags: { a: "x", b: [1, "y"] }, stars: [2, "c"], colors: { c: 99, d: 1 } }))).toEqual({ tags: { b: ["y"] }, stars: ["c"], colors: { d: 1 } });
});
