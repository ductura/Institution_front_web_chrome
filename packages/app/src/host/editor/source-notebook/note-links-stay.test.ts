// ED-NOV-14: notes and the links between them stay out of the export and out of the submission.
// Both are built without them only while nothing there reads them, so the test reads the sources.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { expect, it } from "vitest";

const host = join(__dirname, "..", "..");
const sources = (dir: string): string[] => readdirSync(dir, { withFileTypes: true, recursive: true })
  .filter((entry) => entry.isFile() && /\.(tsx?|mjs)$/.test(entry.name) && !/\.test\./.test(entry.name))
  .map((entry) => join(entry.parentPath, entry.name));
const reading = (dir: string, pattern: RegExp) => sources(dir)
  .filter((file) => pattern.test(readFileSync(file, "utf8")))
  .map((file) => relative(host, file).split(sep).join("/"));

it("no export or submission module reads a note or a note link", () => {
  const notes = /source-notebook|SourceNote|note-links/;
  for (const dir of ["editor/export", "student/submission"]) {
    expect(sources(join(host, dir)).length, dir).toBeGreaterThan(3);
    expect(reading(join(host, dir), notes), dir).toEqual([]);
  }
});

it("nothing outside the notebook reads the links", () => {
  expect(reading(host, /note-links:/)).toEqual(["editor/source-notebook/links.ts"]);
  expect(reading(host, /source-notebook\/links/).filter((file) => !file.startsWith("editor/source-notebook/"))).toEqual([]);
});
