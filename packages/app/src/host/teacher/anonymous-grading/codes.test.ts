import { describe, expect, it } from "vitest";

import { workCode } from "./codes";

const A = "7a1b2c3d-1111-4222-8333-444455556666";
const B = "7a1b2c3d-1111-4222-8333-444455556667";
const student = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("workCode", () => {
  it("is six characters without the ones easily confused", () => {
    expect(workCode(A, student(1))).toMatch(/^[2-9A-HJKMNP-TV-Z]{6}$/);
  });

  it("is the same for the same work and another in another assignment", () => {
    expect(workCode(A, student(1))).toBe(workCode(A, student(1)));
    expect(workCode(B, student(1))).not.toBe(workCode(A, student(1)));
  });

  it("differs between the students of a large assignment", () => {
    const codes = new Set(Array.from({ length: 2000 }, (_, n) => workCode(A, student(n))));
    expect(codes.size).toBe(2000);
  });
});
