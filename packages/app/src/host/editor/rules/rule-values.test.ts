// ED-PARITET-STUDENT: a rule's value in the student's words. Invented faculty ids; the shapes are the package's.
import { describe, expect, it } from "vitest";

import { checkIdOf, styleText, valueText } from "./rule-values";

describe("checkIdOf", () => {
  it("reads the check with and without the faculty in front, and with a number after it", () => {
    expect(checkIdOf("margins")).toBe("margins");
    expect(checkIdOf("izmisljeni--margins")).toBe("margins");
    expect(checkIdOf("izmisljeni--margins-2")).toBe("margins");
  });
  it("takes the longest check and leaves an unknown one alone", () => {
    expect(checkIdOf("x--font-size")).toBe("font-size");
    expect(checkIdOf("x--page-number-start-at-intro")).toBe("page-number-start-at-intro");
    expect(checkIdOf("x--fontana")).toBeNull();
    expect(checkIdOf("title-page")).toBeNull();
  });
});

describe("valueText", () => {
  it("words the formatting rules", () => {
    expect(valueText([11, 12], "x--font-size")).toBe("11 / 12 pt");
    expect(valueText(1.5, "x--line-spacing")).toBe("1,5");
    expect(valueText({ top: 2.5, right: 2.5, bottom: 2.5, left: 2.5 }, "x--margins")).toMatch(/^2,5 cm/);
    expect(valueText({ top: 2.5, right: 2.5, bottom: 2.5, left: 3 }, "x--margins")).toMatch(/3 cm, .*2,5 cm$/);
    expect(valueText(true, "x--paper-size")).toBe("A4");
    expect(styleText("nepoznat-stil")).toBe("nepoznat-stil");
  });
  it("words a range with the Croatian plural", () => {
    expect(valueText({ min: 30, max: 50 }, "x--page-count")).toBe("Od 30 do 50 stranica");
    expect(valueText({ min: null, max: 21 }, "x--page-count")).toMatch(/ 21 stranica$/);
    expect(valueText({ min: 2 }, "x--page-count")).toMatch(/ 2 stranice$/);
  });
  it("never shows the stored form", () => {
    for (const value of [{}, { a: { b: 1 } }, [{}], { required: true }, true]) {
      for (const id of ["", "x--margins", "x--heading-rules", "x--page-count"]) expect(valueText(value, id)).not.toMatch(/[{}[\]]|object|undefined|null/);
    }
  });
});
