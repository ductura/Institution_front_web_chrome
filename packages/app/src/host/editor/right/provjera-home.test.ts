import { describe, expect, it } from "vitest";

import { reviewDocOf as buildReviewDoc } from "../../../../../../src/components/editor/review/model";
import { emptyChapters, provjeraRows } from "./ProvjeraHome";

const doc = buildReviewDoc([
  { kind: "heading", text: "Uvod", level: 1 },
  { kind: "paragraph", text: "Prvi odlomak s nekoliko riječi.", citations: 2 },
  { kind: "heading", text: "Zaključak", level: 1 },
]);

describe("Provjera rows", () => {
  it("names the chapters without text", () => {
    expect(emptyChapters(doc)).toEqual(["2 Zaključak"]);
  });
  it("builds the four rows with plain subtitles", () => {
    const rows = provjeraRows(doc, 0, { min: 10, max: 20 });
    expect(rows.map((r) => r.id)).toEqual(["poglavlja", "opseg", "izvori", "praznine", "mentor", "oblik-stranice"]);
    expect(rows[0]!.ok).toBe(false);
    expect(rows[1]!.ok).toBe(false);
    expect(rows[3]!.ok).toBe(true);
    expect(rows.every((r) => !r.text.includes("·"))).toBe(true);
  });
});
