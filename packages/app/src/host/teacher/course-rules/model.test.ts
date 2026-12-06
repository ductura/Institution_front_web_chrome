import { describe, expect, it } from "vitest";
import { bodyOf, draftOf, emptyBand, emptyDraft, emptyElement, isEmptyBody, parseAmount, validate, validDate, type RulesDraft } from "./model";

const el = (patch: Partial<ReturnType<typeof emptyElement>>) => ({ ...emptyElement(), ...patch });
const draft = (patch: Partial<RulesDraft>): RulesDraft => ({ ...emptyDraft(), ...patch });

describe("course rules model", () => {
  it("accepts nothing at all: every field is optional and has no default", () => {
    expect(validate(emptyDraft())).toEqual({});
    expect(isEmptyBody(bodyOf(emptyDraft()))).toBe(true);
    expect(validate(draft({ elements: [emptyElement()] }))).toEqual({});
  });

  it("parses a comma or a dot, at most two decimals, within range", () => {
    expect(parseAmount("12,5")).toEqual({ ok: true, value: 12.5 });
    expect(parseAmount(" ")).toEqual({ ok: true, value: null });
    expect(parseAmount("1,234")).toEqual({ ok: false, code: "decimals" });
    expect(parseAmount("abc")).toEqual({ ok: false, code: "number" });
    expect(parseAmount("-1")).toEqual({ ok: false, code: "number" });
    expect(parseAmount("10000")).toEqual({ ok: false, code: "range" });
    expect(parseAmount("101", 100)).toEqual({ ok: false, code: "percentRange" });
  });

  it("puts each message at its own field", () => {
    const errors = validate(draft({
      elements: [el({ points: "x", week: "61", date: "2026-02-30", threshold: "5" }), el({ share: "101" })],
    }));
    expect(errors).toMatchObject({
      "elements.0.points": "number", "elements.0.week": "week", "elements.0.date": "date", "elements.0.unit": "unitMissing",
      "elements.1.share": "percentRange",
    });
  });

  it("checks the server's cross rules: shares, threshold above points, pass threshold above the sum", () => {
    expect(validate(draft({ elements: [el({ share: "60" }), el({ share: "41" })] })).elements).toBe("shareSum");
    expect(validate(draft({ elements: [el({ share: "60" }), el({ share: "40" })] })).elements).toBeUndefined();
    // one element without a share: the sum is not checked
    expect(validate(draft({ elements: [el({ share: "90" }), el({ share: "" })] })).elements).toBeUndefined();
    expect(validate(draft({ elements: [el({ points: "10", threshold: "11", unit: "points" })] }))["elements.0.threshold"]).toBe("thresholdAbovePoints");
    expect(validate(draft({ elements: [el({ points: "10", threshold: "10", unit: "points" })] }))).toEqual({});
    const two = [el({ points: "30" }), el({ points: "20" })];
    expect(validate(draft({ elements: two, passThreshold: "51", passUnit: "points" })).passThreshold).toBe("passAbovePoints");
    expect(validate(draft({ elements: two, passThreshold: "50", passUnit: "points" }))).toEqual({});
    expect(validate(draft({ passThreshold: "50" })).passUnit).toBe("unitMissing");
  });

  it("checks the grade scale: each grade once, one kind, rising points", () => {
    const band = (grade: "" | "1" | "2" | "3" | "pass" | "fail", minPoints: string) => ({ ...emptyBand(), grade, minPoints });
    expect(validate(draft({ scale: [band("2", "50"), band("3", "60")] }))).toEqual({});
    expect(validate(draft({ scale: [band("2", "60"), band("3", "50")] }))["scale.1.minPoints"]).toBe("scaleNotRising");
    expect(validate(draft({ scale: [band("2", "50"), band("2", "60")] }))["scale.1.grade"]).toBe("gradeDuplicate");
    expect(validate(draft({ scale: [band("2", "50"), band("pass", "60")] })).scale).toBe("gradeKinds");
    expect(validate(draft({ scale: [band("pass", "40"), band("fail", "50")] }))["scale.0.minPoints"]).toBe("passNotAboveFail");
    expect(validate(draft({ scale: [band("", "")] }))["scale.0.grade"]).toBe("gradeMissing");
  });

  it("limits the texts by characters and by UTF-16 units", () => {
    expect(validate(draft({ signature: "a".repeat(2001) })).signature).toBe("textLong");
    expect(validate(draft({ exam: "😀".repeat(1001) })).exam).toBe("textLong");
    expect(validate(draft({ validity: "a".repeat(2000) }))).toEqual({});
    expect(validate(draft({ elements: [el({ name: "n".repeat(201) })] }))["elements.0.name"]).toBe("nameLong");
  });

  it("builds the body the contract wants and round-trips a read", () => {
    const body = bodyOf(draft({
      elements: [el({ name: " Kolokvij ", points: "30,5", share: "30", threshold: "15", unit: "points", week: "8", date: "2026-11-20" }), emptyElement()],
      passThreshold: "50", passUnit: "percent", signature: "  ", exam: "Ispit",
      scale: [{ ...emptyBand(), grade: "5", minPoints: "90" }],
    }));
    expect(body).toEqual({
      elements: [
        { name: "Kolokvij", points: 30.5, sharePercent: 30, threshold: 15, thresholdUnit: "points", week: 8, date: "2026-11-20" },
        { name: null, points: null, sharePercent: null, threshold: null, thresholdUnit: null, week: null, date: null },
      ],
      passThreshold: 50, passThresholdUnit: "percent", signatureCondition: null, examCondition: "Ispit", partialValidity: null,
      gradeScale: [{ grade: "5", minPoints: 90 }],
    });
    const again = bodyOf(draftOf({
      elements: [{ name: "Kolokvij", points: 30.5, sharePercent: 30, threshold: { value: 15, unit: "points" }, week: 8, date: "2026-11-20" }],
      passThreshold: { value: 50, unit: "percent" }, signatureCondition: null, examCondition: "Ispit", partialValidity: null,
      gradeScale: [{ grade: "5", minPoints: 90 }], enteredByRole: "teacher", enteredAt: null,
    }));
    expect(again.elements[0]).toEqual(body.elements[0]);
    expect(again.passThreshold).toBe(50);
  });

  it("validates calendar dates", () => {
    expect(validDate("2028-02-29")).toBe(true);
    expect(validDate("2027-02-29")).toBe(false);
    expect(validDate("1999-12-31")).toBe(false);
  });
});
