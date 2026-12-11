import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// FUN-ETAPE-PREDAJA-WEB: the section is mounted on "Moji radovi", not only used by its own tests.
describe("course stages are mounted", () => {
  it("MyWorksPage renders CourseStages for a student who has works", () => {
    const page = readFileSync(join(import.meta.dirname, "../courses/WorksPage.tsx"), "utf8");
    expect(page).toContain('import CourseStages from "../course-stages/CourseStages"');
    expect(page).toMatch(/ready && items\.length > 0 \? <CourseStages here="\/student\/moji-radovi" \/>/);
  });
});
