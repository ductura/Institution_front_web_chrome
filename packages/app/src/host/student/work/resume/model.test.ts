import { describe, expect, it } from "vitest";
import { deltaText, parsePlace, plural, resumeDelta, resumePath } from "./model";
import { placeKey, readPlace } from "./store";

const ID = "5a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c01";
const PLACE = { blockId: "b-12", offset: 34, leftWords: 1000, leftComments: 1, nowWords: 1420, nowComments: 3 };

describe("resume delta", () => {
  it("says +420 riječi, 2 nova komentara", () => {
    expect(deltaText(resumeDelta(parsePlace(PLACE)!)!)).toBe("+420 riječi, 2 nova komentara");
  });
  it("leaves out the part that did not change and shows a loss of words", () => {
    expect(deltaText({ words: 0, comments: 1 })).toBe("1 novi komentar");
    expect(deltaText({ words: -30, comments: 0 })).toBe("−30 riječi");
    expect(deltaText({ words: 1, comments: 5 })).toBe("+1 riječ, 5 novih komentara");
  });
  it("is null when nothing changed or the now-numbers are unknown, and fewer comments are not new ones", () => {
    expect(resumeDelta({ ...PLACE, nowWords: 1000, nowComments: 1 })).toBeNull();
    expect(resumeDelta({ blockId: "b", offset: 0, leftWords: 5, leftComments: 0 })).toBeNull();
    expect(resumeDelta({ ...PLACE, nowWords: 1000, nowComments: 0 })).toBeNull();
  });
  it("pluralises like Croatian", () => {
    const f = (n: number) => plural(n, "a", "b", "c");
    expect([1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 101].map(f)).toEqual(["a", "b", "b", "c", "c", "c", "c", "a", "b", "c", "a"]);
  });
});

describe("place record", () => {
  it("rejects anything that is not exactly a place", () => {
    for (const bad of [null, 5, "x", {}, { ...PLACE, blockId: "a b" }, { ...PLACE, offset: -1 }, { ...PLACE, leftWords: 1.5 }, { ...PLACE, nowWords: "9" }]) {
      expect(parsePlace(bad)).toBeNull();
    }
  });
  it("reads from storage, and a broken or missing record is no place", () => {
    const mem = (v: string | null) => ({ getItem: (k: string) => (k === placeKey(ID.toUpperCase()) ? v : null) });
    expect(readPlace(mem(JSON.stringify(PLACE)), ID)).toEqual(PLACE);
    expect(readPlace(mem("{nope"), ID)).toBeNull();
    expect(readPlace(mem(null), ID)).toBeNull();
    expect(readPlace(undefined, ID)).toBeNull();
    expect(readPlace({ getItem: () => { throw new Error("blocked"); } }, ID)).toBeNull();
  });
  it("opens the editor exactly at the place, or plainly without one", () => {
    expect(resumePath(ID, parsePlace(PLACE))).toBe(`/student/radni-prostor/${ID}?mjesto=b-12.34`);
    expect(resumePath(ID, null)).toBe(`/student/radni-prostor/${ID}`);
  });
});
