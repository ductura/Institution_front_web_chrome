import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** The middle dot is not a separator here: a comma, a colon or a sentence says the same and is read aloud. */
const FOLDERS = ["student", "submitted", "shared", "lekta"];

/** Lines that still have one. The number may only go down; a file that reaches zero leaves the list. */
const REMAINING: Record<string, number> = {
  "shared/rounds/Acceptance.tsx": 1,
  "student/courses/CoursePage.tsx": 1,
  "student/courses/CoursesPages.tsx": 1,
  "student/courses/WorksPage.tsx": 1,
  "student/home/WeekPage.tsx": 4,
  // Not a separator on the page only: it is the stored form of a reflection, and older ones are read by it.
  "student/portfolio/PortfolioReflections.tsx": 1,
  "student/submission/receipt/messages.hr.ts": 1,
  "student/works-dialog/WorksDialog.tsx": 1,
};

const sources = (folder: string): string[] => readdirSync(join(__dirname, folder), { withFileTypes: true }).flatMap((entry) => {
  const path = `${folder}/${entry.name}`;
  return entry.isDirectory() ? sources(path) : /\.tsx?$/.test(entry.name) && !entry.name.includes(".test.") ? [path] : [];
});
const comment = /^\s*(\/\/|\/?\*).*$|\/\*.*?\*\/|\s\/\/ .*$/g;
const dots = (path: string) => readFileSync(join(__dirname, path), "utf8").split("\n")
  .filter((line) => line.replace(comment, "").includes("·")).length;

describe("the middle dot as a separator", () => {
  it("is in no text of the student, submitted, shared and lekta screens beyond the known list", () => {
    const found = Object.fromEntries(FOLDERS.flatMap(sources).map((path) => [path, dots(path)] as const).filter(([, n]) => n > 0));
    expect(found).toEqual(REMAINING);
  });
});
