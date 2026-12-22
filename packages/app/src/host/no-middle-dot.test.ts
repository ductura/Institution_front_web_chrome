import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

// "Papir i grafit": parts of a line are joined with a comma, never with "·" (S-07, design alignment 27. 11. 2026.).
// The scan began with the teacher screens and now walks all of src/host. BASELINE counts the lines still to convert.
// It may only shrink: a new file, a higher count or a stale entry fails, so lower it in the change that removes a line.
// Two entries are not shown to anyone and may stay: teacher/work/review/forbidden.ts uses "·" as a hidden placeholder
// for the term scanner, and editor/lekta-core/contents.ts matches it in documents people import.
const ROOT = import.meta.dirname;
const MIDDLE_DOT = /·|\\u00b7|\\xb7|&middot;|&#183;/i;
const COMMENT = /^\s*(\/\/|\{?\/\*|\*)/;
const CLOSED_COMMENT = /\{?\/\*.*?\*\/\}?/g;

const countDotLines = (source: string): number =>
  source.split("\n").map((line) => line.replace(CLOSED_COMMENT, "")).filter((line) => MIDDLE_DOT.test(line) && !COMMENT.test(line)).length;

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.(test|spec)\./.test(entry.name) ? [path] : [];
  });

const BASELINE: Readonly<Record<string, number>> = {
  "editor/assist/messages.hr.ts": 2,
  "editor/attachments/AttachmentItem.tsx": 1,
  "editor/comments/CommentsPanel.tsx": 1,
  "editor/drawings/DrawingItem.tsx": 2,
  "editor/image/ImagePlacement.tsx": 1,
  "editor/import/StudioImport.tsx": 3,
  "editor/import/studio-insert.ts": 3,
  "editor/import/studio-messages.hr.ts": 2,
  "editor/left/StudioReceipts.tsx": 5,
  "editor/lekta-core/contents.ts": 1,
  "editor/lekta/LektaDialog.tsx": 7,
  "editor/ogl-naredbe-a/SampleADialogs.tsx": 1,
  "editor/sheet-import/SheetImport.tsx": 1,
  "editor/source-search/search-model.ts": 1,
  "editor/status/PageJump.tsx": 1,
  "lekta/izvjestaj/IzvjestajPage.tsx": 1,
  "lekta/popravak/PopravakPage.tsx": 1,
  "lekta/povijest/PovijestPage.tsx": 1,
  "shared/revision-plan/SharedPlan.tsx": 1,
  "shared/rounds/Acceptance.tsx": 2,
  "student/addin-word/SnapshotReplay.tsx": 1,
  "student/courses/CoursePage.tsx": 1,
  "student/courses/CoursesPages.tsx": 1,
  "student/courses/WorksPage.tsx": 1,
  "student/home/OfflineDesk.tsx": 1,
  "student/home/WeekPage.tsx": 4,
  "student/portfolio/PortfolioReflections.tsx": 1,
  "student/practice-journal/PracticeJournalPage.tsx": 1,
  "student/submission/receipt/messages.hr.ts": 1,
  "student/submission/revision-review/RevisionReview.tsx": 1,
  "student/time-machine/messages.hr.ts": 1,
  "student/works-dialog/WorksDialog.tsx": 1,
  "submitted/SubmittedOverview.tsx": 3,
  "teacher/work/review/forbidden.ts": 1,
};

describe("screens show no middle dot", () => {
  const files = sourceFiles(ROOT).map((path) => ({ path, name: relative(ROOT, path).replaceAll("\\", "/") }));

  it("reads the whole host, teacher screens included", () => {
    expect(files.filter(({ name }) => name.startsWith("teacher/")).length).toBeGreaterThan(100);
    expect(files.length).toBeGreaterThan(500);
  });

  it("finds no line beyond the baseline, and the baseline holds no stale entry", () => {
    const found = files
      .map(({ path, name }) => [name, countDotLines(readFileSync(path, "utf8"))] as const)
      .filter(([, count]) => count > 0);
    expect(Object.fromEntries(found)).toEqual(BASELINE);
  });

  it("keeps the teacher screens at zero", () => {
    const teacher = Object.keys(BASELINE).filter((name) => name.startsWith("teacher/"));
    expect(teacher).toEqual(["teacher/work/review/forbidden.ts"]);
  });

  it("catches the sign and its escapes, and leaves comments alone", () => {
    expect(countDotLines('const a = `${x} · ${y}`;\nconst b = "\\u00B7";\n<i>&middot;</i>')).toBe(3);
    expect(countDotLines("{/* a, b */} {x} · {y}")).toBe(1);
    expect(countDotLines("  {/* a · b */}\n  {/* a · b\n")).toBe(0);
    expect(countDotLines("// a · b\n/* a · b */\n * a · b\nconst c = `${x}, ${y}`;")).toBe(0);
  });
});
