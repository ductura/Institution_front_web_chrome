// ARH-E7: the teacher's comment bank has one route family in the front, teacher.comment-bank*
// (N-03: kind, label, category, use counts). The server's contract also carries
// teacher.feedback-snippets* (POST-SRV-PREDLOSCI-KOMENTARA: text only, shared with a course),
// a different model the front does not use; switching to it would drop kind, label, category
// and use counts, so the front stays on comment-bank until the owner decides (see the PR).
// This scan keeps it that way: no source outside the generated contract extract names the
// other route, and the bank's own routes are called only from the bank's port.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../..");
const SCANNED = ["src", "public", "packages", "catalog", "app", "e2e"];
const SKIP = new Set(["node_modules", ".git", ".next", "dist", "test-results", "playwright-report"]);
const SOURCE = /\.(?:[cm]?[jt]sx?|html?|json)$/;
/** The generated contract extract describes every server route; it is not a call site. */
const GENERATED = /^src\/client\/migration-contract[^/]*\.generated\.(?:json|ts)$/;
const SELF = "src/client/comment-bank-one-route.test.ts";
const TEST = /\.(?:test|spec)\.[cm]?[jt]sx?$/;

const OTHER_ROUTE = /feedback[-_]?snippets?/i;
/** A call of a bank route by its operation id (usage and uses included). */
const BANK_CALL = /["'`]teacher\.comment-bank[\w.-]*["'`]/;
/** Where the bank's routes may be named outside tests: its port and the client's package-ahead list. */
const BANK_CALLERS = new Set(["packages/app/src/host/teacher/comment-bank/port.ts", "src/client/api.ts"]);

function files(dir: string): string[] {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  return names.flatMap((name) => {
    if (SKIP.has(name)) return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return SOURCE.test(name) ? [path] : [];
  });
}

const all = SCANNED.flatMap((dir) => files(join(ROOT, dir)))
  .map((path) => relative(ROOT, path).split(sep).join("/"))
  .filter((path) => !GENERATED.test(path) && path !== SELF);

describe("comment bank: one route in the front (ARH-E7)", () => {
  it("scans the front's sources", () => {
    expect(all.length).toBeGreaterThan(100);
    expect(all).toContain("packages/app/src/host/teacher/comment-bank/port.ts");
  });

  it("no source names the feedback-snippets route", () => {
    const hits = all.filter((path) => OTHER_ROUTE.test(readFileSync(join(ROOT, path), "utf8")));
    expect(hits).toEqual([]);
  });

  it("the bank's routes are called only from the bank's port", () => {
    const callers = all.filter((path) => !TEST.test(path) && BANK_CALL.test(readFileSync(join(ROOT, path), "utf8")));
    expect(callers.filter((path) => !BANK_CALLERS.has(path))).toEqual([]);
    expect(callers).toContain("packages/app/src/host/teacher/comment-bank/port.ts");
  });

  it("the port reads, saves, changes, removes and counts uses through teacher.comment-bank only", () => {
    const port = readFileSync(join(ROOT, "packages/app/src/host/teacher/comment-bank/port.ts"), "utf8");
    const ids = [...port.matchAll(/["'`](teacher\.[\w.-]+)["'`]/g)].map((match) => match[1]).sort();
    expect(ids).toEqual(["teacher.comment-bank-entry.put", "teacher.comment-bank-use.post", "teacher.comment-bank.delete", "teacher.comment-bank.get", "teacher.comment-bank.post"]);
  });
});
