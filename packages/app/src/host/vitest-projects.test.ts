import { globSync, readFileSync } from "node:fs";
import { matchesGlob, resolve } from "node:path";
import { expect, test } from "vitest";
import config from "../../vitest.config";

// 18 *.test.tsx files were in no project, so they never ran and nothing said so. Every unit test file of this
// package must belong to exactly one project: none means it never runs, two means it runs twice.
type Project = { readonly test: { readonly name: string; readonly include: string[]; readonly exclude?: string[] } };

const ROOT = resolve(import.meta.dirname, "../..");
const projects = (config as unknown as { test: { projects: Project[] } }).test.projects.map((project) => project.test);
// The visual comparison tool has its own runner: its workflow runs these with `node --test`.
const VIZ_WORKFLOW = readFileSync(resolve(ROOT, "../../.github/workflows/viz-usporedba.yml"), "utf8");
const vizArguments = new Set(VIZ_WORKFLOW.split("\n").filter((line) => line.includes("run: node --test ")).flatMap((line) => line.split(/\s+/)));
const runsInVizWorkflow = (file: string) => vizArguments.has(`packages/app/${file}`);
// Most patterns are plain file paths. Glob matching costs far more than comparing text, and with every file
// against every pattern it took longer than a test may take on a busy machine.
const isGlob = (pattern: string) => /[*?{}[\]()!+@\\]/.test(pattern);
const hits = (file: string, patterns: readonly string[] = []) => patterns.some((pattern) => (isGlob(pattern) ? matchesGlob(file, pattern) : pattern === file));
const projectsOf = (file: string) => projects.filter((p) => hits(file, p.include) && !hits(file, p.exclude)).map((p) => p.name);

test("every unit test file belongs to exactly one vitest project", () => {
  const files = ["src", "test-fakes", "e2e"].flatMap((dir) => globSync(`${dir}/**/*.test.{ts,tsx}`, { cwd: ROOT })).filter((file) => !runsInVizWorkflow(file));
  expect(files.length).toBeGreaterThan(1500);
  expect(files.filter((file) => projectsOf(file).length !== 1).map((file) => `${file}: ${projectsOf(file).join("+") || "none"}`)).toEqual([]);
});

test("a file outside the include list is reported, so the check above can fail", () => {
  expect(projectsOf("src/host/example.test.ts")).toEqual(["vm"]);
  expect(projectsOf("src/host/example.test.tsx")).toEqual(["vm"]);
  expect(projectsOf("src/host/example.spec.tsx")).toEqual([]);
});
