import { describe, expect, it } from "vitest";

import { reviewDocOf } from "../../../../../../src/components/editor/review/model";
import { digestHr } from "./digest/messages.hr";
import { workDigest } from "./digest-model";

// Invented text only.
const doc = reviewDocOf([
  { kind: "heading", level: 1, text: "Naslov rada", id: "t" },
  { kind: "heading", level: 2, text: "Uvod", id: "a" },
  { kind: "paragraph", text: "Prva rečenica uvoda. Hipoteza H1 stoji.", citations: 1 },
  { kind: "heading", level: 2, text: "Zaključak", id: "z" },
  { kind: "paragraph", text: "Prvi završetak. Drugi završetak. Treći završetak. H2 je potvrđena.", citations: 2 },
]);

describe("workDigest", () => {
  it("reads the title, the structure, hypotheses and the start of the conclusion", () => {
    const d = workDigest(doc);
    expect(d.title).toBe("Naslov rada");
    expect(d.rows.map((r) => [r.words > 0, r.citations])).toEqual([[true, 1], [true, 2]]);
    expect(d.hypotheses).toEqual(["H1", "H2"]);
    expect(d.conclusionStart).toBe("Prvi završetak. Drugi završetak.");
    expect(d.words).toBeGreaterThan(10);
  });
  it("is empty for an empty work and never invents a conclusion", () => {
    const d = workDigest(reviewDocOf([]));
    expect(d).toEqual({ title: "", words: 0, rows: [], hypotheses: [], conclusionStart: "" });
  });
  it("says honestly what it does not read", () => {
    expect(digestHr.unread).toContain("trenutačno nisu dostupni");
    expect(digestHr.changesNote).toContain("trenutačno nije dostupna");
    expect(JSON.stringify(digestHr)).not.toContain("·");
  });
});
