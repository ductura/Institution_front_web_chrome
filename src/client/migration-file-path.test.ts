import { describe, expect, it } from "vitest";

import { migrationFilePath } from "./api";

// NF-S-EVID-IZVOZ-WEB: the path of a file answer comes from the contract extract, never from a caller's own string.
describe("migrationFilePath", () => {
  it("names the evidence export of one work, with the id encoded", () => {
    expect(migrationFilePath("student.evidence-export.get", { documentId: "rad-demo-izvoz-evidencije-0001" }))
      .toBe("/api/v1/student/works/rad-demo-izvoz-evidencije-0001/evidence-export");
    expect(migrationFilePath("student.evidence-export.get", { documentId: "a/b?c#d" }))
      .toBe("/api/v1/student/works/a%2Fb%3Fc%23d/evidence-export");
  });

  it("refuses parameters the contract refuses and operations that are not a GET of the extract", () => {
    expect(migrationFilePath("student.evidence-export.get", { documentId: "" })).toBeNull();
    expect(migrationFilePath("student.evidence-export.get", { documentId: "x".repeat(257) })).toBeNull();
    expect(migrationFilePath("student.evidence-export.get", { documentId: "a", other: "b" })).toBeNull();
    expect(migrationFilePath("evidence.commit.post", { documentId: "a" })).toBeNull();
  });
});
