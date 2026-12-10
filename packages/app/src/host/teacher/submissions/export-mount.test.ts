// NF-N-IZVOZ-WEB: the submissions page mounts the status export for its assignment, next to the bulk download,
// only inside the grade gate: a practice assignment gets no export action (PIL-D1-BEZ-OCJENE).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(import.meta.dirname, "SubmissionsPage.tsx"), "utf8");

describe("submissions page export mount", () => {
  it("mounts the assignment's export inside GradeGate, after the bulk download", () => {
    const gate = source.slice(source.indexOf("<GradeGate"), source.indexOf("</GradeGate>"));
    expect(gate).toContain("<BulkDownload");
    expect(gate).toMatch(/<ExportActions scope="assignment" id=\{assignmentId\}/);
    expect(gate.indexOf("<ExportActions")).toBeGreaterThan(gate.indexOf("<BulkDownload"));
  });

  it("holds the one export component of the overview, not a second one", () => {
    expect(source).toContain('from "../n17/ExportActions"');
  });
});
