import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import ts from "typescript";
import { describe, expect, it } from "vitest";

/*
 * ARH-W3: a deadline, a chosen day and a shown time are on the clock of the
 * institution (Europe/Zagreb), never on the clock of the device. A deadline
 * typed as 23:59 on a device in London was sent an hour late. This guard reads
 * the sources and names every place that asks the device for its zone:
 * use zagrebInstant / zagrebWall / zagrebLocalMinute (src/lib/i18n/zagreb.ts),
 * useRegion for what a person reads, or a formatter with a `timeZone`.
 */

const REPO_ROOT = fileURLToPath(new URL("../../../..", import.meta.url));
const ROOTS = ["src", "packages"];
const SKIPPED = new Set(["node_modules", "dist", "build", ".next", "e2e", "tests", "test-fakes", "public"]);

const GETTERS = /^(get|set)(FullYear|Month|Date|Day|Hours|Minutes)$/;
/** "2026-12-27", "2026-12-27T23:59" and the like without Z or an offset, as the end of a text. */
const LOCAL_END = /T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;
/** Names that a typed date and time goes by; `new Date(name)` reads it on the device's clock. */
const LOCAL_NAME = /^(local|typed|wall)/i;

function hasTimeZone(options: ts.Expression | undefined): boolean {
  if (options === undefined) return false;
  if (!ts.isObjectLiteralExpression(options)) return true; // named elsewhere: its own literal is not a call
  return options.properties.some((p) => ts.isSpreadAssignment(p) || (p.name !== undefined && p.name.getText() === "timeZone"));
}

function readsLocalText(argument: ts.Expression): boolean {
  if (ts.isStringLiteralLike(argument)) return LOCAL_END.test(argument.text);
  if (ts.isTemplateExpression(argument)) return LOCAL_END.test(argument.templateSpans.at(-1)!.literal.text);
  return ts.isIdentifier(argument) && LOCAL_NAME.test(argument.text);
}

/** What asks the device for its zone, by line. */
function deviceClock(path: string, text: string): string[] {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found: string[] = [];
  const add = (node: ts.Node, what: string) => found.push(`${source.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${what}`);
  const visit = (node: ts.Node) => {
    if (ts.isNewExpression(node) || ts.isCallExpression(node)) {
      const callee = node.expression.getText();
      const [first, second] = node.arguments ?? [];
      if (ts.isNewExpression(node) && callee === "Date" && ((node.arguments?.length ?? 0) > 1 || (first && readsLocalText(first)))) add(node, "new Date(local)");
      if (callee === "Date.parse" && first && readsLocalText(first)) add(node, "Date.parse(local)");
      if (callee === "Intl.DateTimeFormat" && !hasTimeZone(second)) add(node, "Intl.DateTimeFormat");
      if (ts.isPropertyAccessExpression(node.expression)) {
        const name = node.expression.name.text;
        const ofDate = ts.isNewExpression(node.expression.expression) && node.expression.expression.expression.getText() === "Date";
        if (GETTERS.test(name)) add(node, name);
        // toLocaleString is a number's as well: only the one of a Date counts.
        if ((/^toLocale(Date|Time)String$/.test(name) || (name === "toLocaleString" && ofDate)) && !hasTimeZone(second)) add(node, name);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

function* sources(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIPPED.has(entry.name) || dir.includes(`${sep}host`)) yield* sources(join(dir, entry.name));
    } else if (/\.tsx?$/.test(entry.name) && !/\.(test|spec|d)\.tsx?$/.test(entry.name)) yield join(dir, entry.name);
  }
}

/**
 * Written by other sessions: there the count may not grow, but a fix does not
 * have to touch this file in the same change. Everywhere else it is exact.
 */
const OWNED_ELSEWHERE = ["packages/app/src/host/editor/", "src/components/editor/", "packages/lekta/", "packages/dodatak-word/"];

/** Listed places with fewer reads than listed: the number is lowered or the line removed, so that it cannot come back. */
function stale(now: Readonly<Record<string, number>>, listed: Readonly<Record<string, number>>): string[] {
  return Object.keys(listed).filter((path) => (now[path] ?? 0) < listed[path]! && !OWNED_ELSEWHERE.some((prefix) => path.startsWith(prefix)));
}

/** Places that still read the device's clock, with how many times. The list may only get shorter. */
const EXCEPTIONS: Readonly<Record<string, number>> = {
  "packages/app/src/host/editor/assist/deadlines.ts": 3,
  "packages/app/src/host/editor/assistant-chat/assistant-chat.ts": 1,
  "packages/app/src/host/editor/bibliography/teacher/TeacherBibliographyHost.tsx": 3,
  "packages/app/src/host/editor/bibliography/teacher/literature-model.ts": 3,
  "packages/app/src/host/editor/left/left-model.ts": 5,
  "packages/app/src/host/editor/mentor/mentor-model.ts": 1,
  "packages/app/src/host/editor/ogl-naredbe-a/SampleADialogs.tsx": 1,
  "packages/app/src/host/editor/proof-requests/proof-requests.ts": 3,
  "packages/app/src/host/editor/save-status/RecoveryOffer.tsx": 1,
  "packages/app/src/host/editor/work/consult/consult-model.ts": 3,
  "packages/app/src/host/lekta/alati/AlatiPage.tsx": 1,
  "packages/app/src/host/public/landing/How.tsx": 1,
  "packages/dodatak-word/src/Okno.tsx": 1,
  "packages/lekta/src/analysis/analyze-docx.ts": 1,
  "packages/lekta/src/tools/hr-date.ts": 5,
  "src/components/editor/mentor/consultation-slots/slots-logic.ts": 1,
  "src/components/editor/pages/cover.ts": 2,
  "src/components/editor/review/checks.ts": 1,
  "src/components/editor/work-head/work-local.ts": 2,
};

describe("the clock of the institution", () => {
  it("no new place reads the device's zone, and a fixed place leaves the list", () => {
    const now: Record<string, number> = {};
    const lines: string[] = [];
    for (const root of ROOTS) {
      for (const file of sources(join(REPO_ROOT, root))) {
        const path = relative(REPO_ROOT, file).split(sep).join("/");
        const text = readFileSync(file, "utf8");
        if (!/Date|[gs]et(Month|Day|Hours|Minutes)|toLocaleTime/.test(text)) continue; // most files: not worth parsing
        const found = deviceClock(path, text);
        if (found.length === 0) continue;
        now[path] = found.length;
        if (found.length > (EXCEPTIONS[path] ?? 0)) lines.push(...found.map((f) => `${path}:${f}`));
      }
    }
    expect(lines).toEqual([]);
    expect(stale(now, EXCEPTIONS)).toEqual([]);
  }, 60_000);

  it("asks for a shorter list after a fix, except in the folders of other sessions", () => {
    const listed = { "packages/app/src/host/student/a.ts": 2, "src/app/b.ts": 1, "packages/app/src/host/editor/c.ts": 2, "src/components/editor/d.ts": 1, "packages/lekta/src/e.ts": 1, "packages/dodatak-word/src/f.ts": 1 };
    expect(stale({}, listed)).toEqual(["packages/app/src/host/student/a.ts", "src/app/b.ts"]);
    expect(stale({ ...listed, "packages/app/src/host/student/a.ts": 1 }, listed)).toEqual(["packages/app/src/host/student/a.ts"]);
    expect(stale(listed, listed)).toEqual([]);
  });

  it("recognises what it is there to stop", () => {
    const flagged = (code: string) => deviceClock("a.ts", code).length;
    for (const bad of [
      "new Date(local)", "new Date(`${day}T00:00`)", 'new Date("2026-12-27T23:59")', "new Date(2027, 1, 1)", "Date.parse(`${day}T23:59:00`)",
      'new Date(at).toLocaleString("hr-HR")', 'day.toLocaleDateString("hr-HR", { day: "numeric" })', "day.toLocaleTimeString()",
      'new Intl.DateTimeFormat("hr-HR", { hour: "2-digit" })', "now.getHours()", "now.getDate()",
    ]) expect(flagged(bad), bad).toBe(1);
    for (const good of [
      "new Date(iso)", "new Date()", "new Date(`${day}T00:00:00Z`)", 'new Date("2026-12-27T23:59:00+01:00")', 'count.toLocaleString("hr-HR")',
      'new Date(at).toLocaleString("hr-HR", { timeZone: ZAGREB })', 'new Intl.DateTimeFormat("hr-HR", { hour: "2-digit", timeZone: "UTC" })', "now.getUTCHours()", "now.getTime()",
    ]) expect(flagged(good), good).toBe(0);
  });
});
