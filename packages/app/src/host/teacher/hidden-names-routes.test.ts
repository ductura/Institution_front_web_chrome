// ARH-S8c: while names are hidden these routes answer 503, so a teacher screen that asks one of them directly
// stops working. The shared readers ask the second route after the 503; every other file goes through them.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const HOST = "packages/app/src/host/";
/** The first route, its second one, and the files that may name the first because they also ask the second. */
const FIRST_ROUTES: Record<string, { second: string; readers: string[] }> = {
  "work.versions.get": {
    second: "work.versions-second.get", readers: ["src/client/work-versions.ts", "src/components/editor/diff/comparison-read.ts"],
  },
  "teacher.submission-history.get": {
    second: "teacher.submission-history-third.get",
    readers: [`${HOST}teacher/n06/submission-rounds.ts`, `${HOST}teacher/submissions/history/contract.ts`],
  },
  "teacher.merlin-roster.get": { second: "teacher.merlin-roster-second.get", readers: ["src/client/merlin-export.ts"] },
  "teacher.submission-receipt.get": {
    second: "teacher.submission-receipt-second.get",
    readers: [
      `${HOST}teacher/n06/read.ts`, `${HOST}teacher/review/event-log/read.ts`, "src/client/teacher-reads.ts", "src/client/teacher-work.ts",
    ],
  },
  "teacher.declaration-third.get": { second: "teacher.declaration-fourth.get", readers: ["src/client/declaration.ts"] },
  // The web no longer calls these two: neither has a state for a declaration that is held back.
  "teacher.declaration.get": { second: "", readers: [] },
  "teacher.declaration-second.get": { second: "", readers: [] },
};
/** An earlier receipt cannot be read while the names are hidden, on any route: its reader says so instead of asking again. */
const FIRST_ONLY: Record<string, string[]> = { "teacher.submission-history.get": ["src/client/replay-record/earlier-receipt.ts"] };
/** The first route, and the files that read it: each only through askWithheld, which holds the pair. */
const PAIRED: Record<string, string[]> = {
  "teacher.submissions.get": [`${HOST}teacher/assignment-facts/read.ts`, `${HOST}teacher/n17/today/port.ts`, `${HOST}teacher/overview.tsx`, "src/client/teacher-submissions.ts"],
  "teacher.submission-detail.get": ["src/client/teacher-submissions.ts"],
  "teacher.assignment-submissions.post": [`${HOST}teacher/assignment-card/dashboard-queue.ts`, `${HOST}teacher/n13/submissions.ts`],
  "teacher.assignment-overview.get": [`${HOST}teacher/assignment-facts/read.ts`, "src/client/deadline-extensions.ts", "src/client/teacher-reads.ts"],
  "teacher.assignment-follow-up.get": [`${HOST}teacher/assignment-facts/read.ts`],
};
/** askWithheld itself: the one place that holds the pairs. */
const PAIRS = "src/client/withheld-reads.ts";
const ROOT = join(import.meta.dirname, "../../../../..");
/** The teacher's screen of a submitted work lives beside the teacher's folder (#2937); the shared readers and components at the root. */
const FOLDERS = [`${HOST}teacher/`, `${HOST}submitted/teacher/`, "src/client/", "src/components/"];
const sources = FOLDERS
  .flatMap((folder) => readdirSync(join(ROOT, folder), { recursive: true, encoding: "utf8" }).map((file) => `${folder}${file}`))
  // Tests, fake ports and generated contracts name routes without asking them.
  .filter((file) => /\.tsx?$/.test(file) && !/node_modules|\.(?:test|spec|fixture|generated)\.tsx?$|(?:^|\/)fake-port\.tsx?$/.test(file))
  .map((file) => ({ file, code: readFileSync(join(ROOT, file), "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "") }));
/** The route as a string of the code, in any of the three kinds of quotes. */
const named = (route: string) => new RegExp(`(["'\`])${route.replaceAll(".", "\\.")}\\1`, "g");
const asking = (route: string) => sources.filter(({ code }) => code.search(named(route)) !== -1);

it("the scan covers the screen of a submitted work, the shared readers and the shared components too", () => {
  const files = sources.map(({ file }) => file);
  expect(files).toContain(`${HOST}submitted/teacher/TeacherSubmitted.tsx`);
  expect(files).toContain(PAIRS);
  expect(files).toContain("src/components/editor/diff/comparison-read.ts");
  expect(files.length).toBeGreaterThan(300);
});

it("a route is found in every kind of quotes", () => {
  for (const code of ['call("a.b.get")', "call('a.b.get')", "call(`a.b.get`)"]) expect(code.search(named("a.b.get"))).toBe(5);
  expect('call("a.b.get-second")'.search(named("a.b.get"))).toBe(-1);
});

it.each(Object.entries(FIRST_ROUTES))("only the shared readers ask %s, and they also ask the second route", (first, { second, readers }) => {
  const only = FIRST_ONLY[first] ?? [];
  const found = asking(first);
  expect(found.map(({ file }) => file).sort()).toEqual([...readers, ...only].sort());
  for (const { file, code } of found) if (!only.includes(file)) expect(code.search(named(second)), file).not.toBe(-1);
});

it.each(Object.entries(PAIRED))("%s is asked only through askWithheld", (first, readers) => {
  const found = asking(first).filter(({ file }) => file !== PAIRS);
  expect(found.map(({ file }) => file).sort()).toEqual([...readers].sort());
  for (const { file, code } of found) {
    // A type or a comparison may name the route too; a call may not, except askWithheld.
    const calls = [...code.matchAll(named(first))].map((use) => code.slice(0, use.index)).filter((before) => /\(\s*$/.test(before));
    expect(calls.length, file).toBeGreaterThan(0);
    for (const before of calls) expect(before.trimEnd().endsWith("askWithheld("), file).toBe(true);
  }
});
