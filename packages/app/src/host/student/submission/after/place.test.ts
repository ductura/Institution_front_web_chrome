import { describe, expect, it } from "vitest";
import { paragraphFor } from "./place";

const A = "22222222-2222-4222-8222-222222222222", B = "44444444-4444-4444-8444-444444444444";

describe("the paragraph a place is kept on", () => {
  it("is the marked one, or the last one above what the server has no paragraph for", () => {
    const order = [A, B, "uz-rad-1", "popis-literature"];
    expect(paragraphFor(A, order)).toBe(A);
    expect(paragraphFor("popis-literature", order)).toBe(B);
    expect(paragraphFor("uz-rad-1", order)).toBe(B);
  });
  it("stays as it is when nothing stands above it, so the server refuses it", () => {
    expect(paragraphFor("popis-literature", ["popis-literature", A])).toBe("popis-literature");
    expect(paragraphFor("nepoznato", [A])).toBe("nepoznato");
  });
});
