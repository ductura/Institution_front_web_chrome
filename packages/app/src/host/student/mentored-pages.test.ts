import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

// DEMO-POP-1: a mentored work (a thesis) has no course, so student.assignments.get alone never names it and
// editorWorkRead answered "not found": the receipt of a submitted thesis showed "Stranica ne postoji".
// The editor keeps both results until it knows whether the network is down. All pages combine both lists.
const pages = ["WorkEditorPage.tsx", "submission/index.tsx", "other/index.tsx"];

it.each(pages)("DEMO-POP-1: %s finds a mentored work by id", (page) => {
  const source = readFileSync(join(import.meta.dirname, page), "utf8");
  expect(source).toContain("editorWorkRead(");
  if (page === "WorkEditorPage.tsx") {
    expect(source).toContain('client("student.mentored-assignments.get", NONE)');
    expect(source).toContain("frameSource(assignmentId, courses, mentored, workAnswer)");
    expect(readFileSync(join(import.meta.dirname, "work/frame-source.ts"), "utf8")).toContain("withMentored(courses, mentored)");
    return;
  }
  expect(source).toMatch(/withMentoredAssignments\(createApi\(\)\)/);
  expect(source).not.toMatch(/const client = createApi\(\);/);
});
