import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// WEB-V17-RUBRIC-STUDENT: the card is used by the student's work page (not only by a test), once, and not in
// the step before submission, which another task holds.
describe("the rubric card is mounted", () => {
  it("WorkEditorPage.tsx mounts RubricCard in the instructions section with the assignment id", () => {
    const source = readFileSync(join(import.meta.dirname, "../WorkEditorPage.tsx"), "utf8");
    expect(source).toContain('from "./rubric/RubricCard"');
    expect(source.match(/<RubricCard assignmentId=\{assignmentId\}/g)).toHaveLength(1);
  });

  // NF-N-OBRAZ-STUD-WEB: the published assessment sits in the same "Upute" view, once, with the work's document id.
  it("WorkEditorPage.tsx mounts PublishedAssessment once, with the work's document", () => {
    const source = readFileSync(join(import.meta.dirname, "../WorkEditorPage.tsx"), "utf8");
    expect(source).toContain('import("./rubric/PublishedAssessment")');
    expect(source.match(/<PublishedAssessment key=\{documentId\} documentId=\{documentId\}/g)).toHaveLength(1);
  });

  // Codex P1: a submitted work shows it too, in the aside, with the receipt's document.
  it("the submitted aside mounts PublishedAssessment with the receipt's document", () => {
    const source = readFileSync(join(import.meta.dirname, "../WorkEditorPage.tsx"), "utf8");
    expect(source).toContain("<PublishedAssessment key={receipt.documentId} documentId={receipt.documentId}");
  });
});
