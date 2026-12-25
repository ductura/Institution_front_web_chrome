import { expect, it } from "vitest";

import { runCore } from "./report";

// Lekta's checks are tested in packages/lekta/tests/l1-core.test.ts; here only how the report is put together.
it("gives Lekta's areas first, then citations and footnotes, and counts the deviations of all", () => {
  const report = runCore({
    blocks: [{ index: 0, kind: "heading", text: "Uvod", level: 1 }, { index: 1, kind: "paragraph", text: "Kratak tekst." }],
    citations: [{ block: 1, sourceId: "nema" }],
    footnotes: [{ id: 1, text: "Ibid." }],
  }, { wordMin: 100, wordMax: null, requiredSections: ["Uvod", "Zaključak"] });
  expect([...new Set(report.findings.map((f) => f.area))]).toEqual(["headings", "sections", "scope", "contents", "elements", "consistency", "references", "legal"]);
  const deviations = report.findings.filter((f) => f.status === "deviation");
  expect(deviations.map((f) => f.id)).toEqual(expect.arrayContaining(["sections-missing", "scope-short", "cite-unknown"]));
  expect(report.deviations).toBe(deviations.length);
});
