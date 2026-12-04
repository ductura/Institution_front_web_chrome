import { describe, expect, it } from "vitest";

import type { Finding } from "../../../../../../src/components/editor/review/checks";
import { summaryLine, uputeSummary } from "./upute-model";

const f = (severity: Finding["severity"]): Finding => ({ id: "x", kind: "hole", severity, block: 0, blockId: null, pos: 0, chapter: 0, excerpt: "", note: "", key: "k" });

describe("uputeSummary", () => {
  it("counts the marks left for later as blocking and the rest as warnings", () => {
    expect(uputeSummary([f("required"), f("advisory"), f("advisory")])).toEqual({ blocking: 1, warnings: 2 });
  });
  it("says nothing blocks when nothing does", () => {
    expect(summaryLine({ blocking: 0, warnings: 3 })).toBe("Zahtjevi fakulteta su u lijevom panelu, pod Zahtjevi rada. Ništa ne blokira predaju, 3 upozorenja.");
  });
});
