import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// FUN-ETAPE-PREDAJA-WEB: the stages are mounted on "Moji radovi", not only used by their own tests.
// DIZ-POPIS-RADOVI: they sit under each work's card, read once for the page.
describe("course stages are mounted", () => {
  it("MyWorksPage reads the stages and puts each work's stages in its card", () => {
    const page = readFileSync(join(import.meta.dirname, "../courses/WorksPage.tsx"), "utf8");
    expect(page).toContain('import { StagesStatus, WorkStages, useCourseStages } from "../course-stages/CourseStages"');
    expect(page).toContain('useCourseStages({ here: "/student/moji-radovi" })');
    expect(page).toMatch(/<WorkStages work=\{s\} stages=\{stages\} \/>/);
    expect(page).toContain("<StagesStatus stages={stages} />");
  });
});
