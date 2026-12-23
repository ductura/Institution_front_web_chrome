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
const sources = readdirSync(import.meta.dirname, { recursive: true, encoding: "utf8" })
  // Fake ports answer calls in tests; they never send one.
  .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$|(?:^|\/)fake-port\.tsx?$/.test(file))
  .map((file) => ({ file, code: readFileSync(join(import.meta.dirname, file), "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "") }));

it.each(Object.entries(FIRST_ROUTES))("only the shared readers ask %s, and they also ask the second route", (first, { second, readers }) => {
  expect(sources.length).toBeGreaterThan(100);
  const asking = sources.filter(({ code }) => code.includes(`"${first}"`));
  expect(asking.map(({ file }) => file).sort()).toEqual(readers);
  for (const { file, code } of asking) expect(code, file).toContain(`"${second}"`);
});
