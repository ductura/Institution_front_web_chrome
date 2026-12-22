// ARH-E1: requests for a longer deadline and for a late submission go through the extension contract alone (the two
// extension-requests-v2 lists, student.extension-request.post and .delete, teacher.extension-request-decision.post).
// The old deadline-request routes have no use left, and this text scan keeps it so: no shipped file names one. Test
// files, generated contract files and e2e are not scanned.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../..");
const SKIP = new Set(["node_modules", ".git", "dist", "e2e", ".next", "test-results", "playwright-report", "_cekanje"]);
const SOURCE = /\.(?:[cm]?[jt]sx?)$/;
const NOT_SCANNED = /\.(?:test|spec)\.[cm]?[jt]sx?$|\.generated\.[cm]?[jt]s$/;
/**
 * An old route id as a string (a call names it so; a comment naming it is not a call), or an old route's URL
 * (an import path such as "src/client/deadline-requests" is neither).
 */
const OLD_ROUTE = /(?<=["'`])(?:student|teacher)\.deadline-request[a-z.-]*(?=["'`])|\/assignments\/[^"'`\s]*\/deadline-requests/g;

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sources(path, out);
    else if (SOURCE.test(name) && !NOT_SCANNED.test(name)) out.push(relative(ROOT, path).split(sep).join("/"));
  }
  return out;
}

describe("no deadline-request call is left (ARH-E1)", () => {
  const files = [...sources(join(ROOT, "src")), ...sources(join(ROOT, "packages"))];
  const hits = (file: string) => [...readFileSync(join(ROOT, file), "utf8").matchAll(OLD_ROUTE)].map((m) => m[0]);

  it("scans the client and the app", () => {
    expect(files).toContain("src/client/deadline-requests.ts");
    expect(files.some((f) => f.startsWith("packages/app/src/host/student/courses/extension-request/"))).toBe(true);
  });

  it("no shipped file names an old route", () => {
    const found = Object.fromEntries(files.map((f) => [f, hits(f)] as const).filter(([, h]) => h.length > 0));
    expect(found).toEqual({});
  });

  it("both kinds go through the extension contract", () => {
    const student = readFileSync(join(ROOT, "src/client/student-deadline-requests.ts"), "utf8");
    const teacher = readFileSync(join(ROOT, "src/client/deadline-requests.ts"), "utf8");
    expect(student).toContain('"student.extension-requests-second.get"');
    expect(student).toContain('"student.extension-request.post"');
    expect(student).toContain('"student.extension-request.delete"');
    expect(teacher).toContain('"teacher.extension-requests-second.get"');
    expect(teacher).toContain('"teacher.extension-request-decision.post"');
  });

  it("the scan does see an old route when there is one", () => {
    const old = 'client("student.deadline-request.post") fetch("/api/v1/student/assignments/x/deadline-requests")';
    expect([...old.matchAll(OLD_ROUTE)]).toHaveLength(2);
  });
});
