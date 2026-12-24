// ARH-S8c: while names are hidden these routes answer 503, so a teacher screen that asks one of them directly
// stops working. The shared readers ask the second route after the 503; every other file goes through them.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

/** The first route, and the files that may name it because they also ask the second one. */
const FIRST_ROUTES: Record<string, { second: string; readers: string[] }> = {
  "work.versions.get": { second: "work.versions-second.get", readers: [] },
  "teacher.submission-history.get": {
    second: "teacher.submission-history-second.get", readers: ["n06/submission-rounds.ts", "submissions/history/contract.ts"],
  },
  "teacher.merlin-roster.get": { second: "teacher.merlin-roster-second.get", readers: [] },
};
/** The first route, and the files that read it: each only through askWithheld, which holds the pair. */
const PAIRED: Record<string, string[]> = {
  "teacher.submissions.get": ["assignment-facts/read.ts", "overview.tsx"],
  "teacher.submission-detail.get": [],
  "teacher.assignment-submissions.post": ["assignment-card/dashboard-queue.ts", "n13/submissions.ts"],
  "teacher.assignment-overview.get": ["assignment-facts/read.ts"],
  "teacher.assignment-follow-up.get": ["assignment-facts/read.ts"],
};
/** The teacher's screen of a submitted work lives beside this folder (#2937); its files carry the prefix. */
const SUBMITTED = "../submitted/teacher/";
const filesOf = (folder: string) => readdirSync(join(import.meta.dirname, folder), { recursive: true, encoding: "utf8" }).map((file) => `${folder}${file}`);
const sources = [...filesOf(""), ...filesOf(SUBMITTED)]
  // Fake ports answer calls in tests; they never send one.
  .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$|(?:^|\/)fake-port\.tsx?$/.test(file))
  .map((file) => ({ file, code: readFileSync(join(import.meta.dirname, file), "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "") }));

it("the scan covers the screen of a submitted work too", () => {
  expect(sources.map(({ file }) => file)).toContain(`${SUBMITTED}TeacherSubmitted.tsx`);
});

it.each(Object.entries(FIRST_ROUTES))("only the shared readers ask %s, and they also ask the second route", (first, { second, readers }) => {
  expect(sources.length).toBeGreaterThan(100);
  const asking = sources.filter(({ code }) => code.includes(`"${first}"`));
  expect(asking.map(({ file }) => file).sort()).toEqual(readers);
  for (const { file, code } of asking) expect(code, file).toContain(`"${second}"`);
});

it.each(Object.entries(PAIRED))("%s is asked only through askWithheld", (first, readers) => {
  const asking = sources.filter(({ code }) => code.includes(`"${first}"`));
  expect(asking.map(({ file }) => file).sort()).toEqual(readers);
  for (const { file, code } of asking) {
    const uses = code.split(`"${first}"`).slice(0, -1);
    // The type of the transport may name the route too; nothing else may.
    for (const before of uses) expect(before.endsWith("askWithheld(") || before.endsWith("WithheldCall<"), file).toBe(true);
    expect(code, file).toContain(`askWithheld("${first}"`);
  }
});
