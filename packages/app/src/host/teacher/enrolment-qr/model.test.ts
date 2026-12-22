import { describe, expect, it } from "vitest";
import { codeOfLink, enrolLink, enrolQr } from "./model";

describe("enrolLink", () => {
  it("carries the cleaned code to the student's enrolment page, under the host's base", () => {
    expect(enrolLink("https://ductura.example", "/app", "ab12-cd34 ef")).toBe("https://ductura.example/app/student/upis-u-kolegij?kod=AB12CD34EF");
  });
  it("gives nothing for an empty code, an overlong code or a bad origin", () => {
    expect(enrolLink("https://ductura.example", "", " - ")).toBeNull();
    expect(enrolLink("https://ductura.example", "", "A".repeat(65))).toBeNull();
    expect(enrolLink("", "", "ABCD1234")).toBeNull();
    expect(enrolLink("javascript://x", "", "ABCD1234")).toBeNull();
  });
  it("is read back to the same code by the student's field (round trip)", () => {
    for (const code of ["ABCD1234", "Z9Y8-X7W6", "A".repeat(32)]) {
      expect(codeOfLink(enrolLink("http://localhost:3000", "", code) ?? "")).toBe(code.replace(/-/g, ""));
    }
  });
});

describe("enrolQr", () => {
  it("draws a link and refuses none", () => {
    const qr = enrolQr(enrolLink("https://ductura.example", "", "ABCD1234"));
    expect(qr?.size).toBeGreaterThan(20);
    expect(qr?.d).toMatch(/^M\d+ \d+h/);
    expect(enrolQr(null)).toBeNull();
  });
});
