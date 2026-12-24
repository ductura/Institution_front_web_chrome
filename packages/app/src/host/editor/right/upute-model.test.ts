import { describe, expect, it } from "vitest";

import type { Finding } from "../../../../../../src/components/editor/review/checks";
import { summaryLine, uputeSummary } from "./upute-model";

const f = (severity: Finding["severity"]): Finding => ({ id: "x", kind: "hole", severity, block: 0, blockId: null, pos: 0, chapter: 0, excerpt: "", note: "", key: "k" });

describe("uputeSummary", () => {
  it("counts the marks left for later apart from the warnings", () => {
    expect(uputeSummary([f("required"), f("advisory"), f("advisory")])).toEqual({ places: 1, warnings: 2 });
  });
  it("never says that a mark or a warning stops the submission", () => {
    expect(summaryLine({ places: 0, warnings: 3 })).toBe("Zahtjevi fakulteta su u lijevom panelu, pod Zahtjevi rada. Nema oznaka za dopunu, 3 upozorenja. Ne zaustavljaju predaju.");
    expect(summaryLine({ places: 1, warnings: 1 })).toContain("1 mjesto za dopunu, 1 upozorenje. Ne zaustavljaju predaju.");
    expect(summaryLine({ places: 2, warnings: 0 })).not.toContain("blokira");
    expect(summaryLine({ places: 21, warnings: 21 })).toContain("21 mjesto za dopunu, 21 upozorenje.");
    expect(summaryLine({ places: 0, warnings: 0 })).toBe("Zahtjevi fakulteta su u lijevom panelu, pod Zahtjevi rada. Nema oznaka za dopunu ni upozorenja.");
  });
});
