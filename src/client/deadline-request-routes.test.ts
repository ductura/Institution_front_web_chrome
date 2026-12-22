// ARH-E1: a request for a longer deadline goes through the extension contract (student.extension-request.post,
// student.extension-requests.get, teacher.extension-requests.get, teacher.extension-request-decision.post), so the
// student's reason (N-13, reasonId) reaches the server. The old deadline-request routes stay only where the new
// contract has no counterpart: a late submission (filed, read, decided) and the withdrawal. This text scan pins that
// closed list: no shipped file outside src/client names an old route, and in src/client each old route is called once,
// from the function the gap needs. Test files, generated contract files and e2e are not scanned.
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

/** The only old calls left, each where the extension contract has no counterpart (said in the PR). */
const ALLOWED: Record<string, readonly string[]> = {
  "src/client/student-deadline-requests.ts": [
    "student.deadline-requests.get", // the late-submission read (the extension read is student.extension-requests.get)
    "student.deadline-request.post", // filing a late submission
    "student.deadline-request.delete", // withdrawing either kind: the extension contract has no withdrawal
  ],
  "src/client/deadline-requests.ts": [
    "teacher.deadline-requests.get", // the late submissions of the teacher's list (extensions filtered out)
    "teacher.deadline-request-decision.post", // deciding a late submission
  ],
};

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sources(path, out);
    else if (SOURCE.test(name) && !NOT_SCANNED.test(name)) out.push(relative(ROOT, path).split(sep).join("/"));
  }
  return out;
}

describe("no deadline-request call outside the closed gap list (ARH-E1)", () => {
  const files = [...sources(join(ROOT, "src")), ...sources(join(ROOT, "packages"))];
  const hits = (file: string) => [...readFileSync(join(ROOT, file), "utf8").matchAll(OLD_ROUTE)].map((m) => m[0]);

  it("scans the client and the app", () => {
    expect(files).toContain("src/client/deadline-requests.ts");
    expect(files.some((f) => f.startsWith("packages/app/src/host/student/courses/extension-request/"))).toBe(true);
  });

  it("each old route is called once, only from the client function the gap needs", () => {
    const found = Object.fromEntries(files.map((f) => [f, hits(f)] as const).filter(([, h]) => h.length > 0));
    expect(found).toEqual(ALLOWED);
  });

  it("the extension calls go through the new contract", () => {
    const student = readFileSync(join(ROOT, "src/client/student-deadline-requests.ts"), "utf8");
    const teacher = readFileSync(join(ROOT, "src/client/deadline-requests.ts"), "utf8");
    expect(student).toContain('"student.extension-request.post"');
    expect(student).toContain('"student.extension-requests.get"');
    expect(teacher).toContain('"teacher.extension-requests.get"');
    expect(teacher).toContain('"teacher.extension-request-decision.post"');
  });
});
