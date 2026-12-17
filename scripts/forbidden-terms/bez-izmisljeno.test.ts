import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

// BEZ-IZMISLJENO-WEB: the word "izmišljen/izmišljeno" (and its verb forms) must not be written anywhere in the app.
// The one exception is the sentence of the GenUI rules of use that describes false sources ("dijelom ili u
// potpunosti izmišljeni"). The stem is assembled so that this file does not contain the word itself.

const REPO = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const STEM = new RegExp(["izmi", "šlj"].join(""), "i");
const EXCEPTION_SENTENCE = ["dijelom ili u potpunosti izmi", "šljeni"].join("");
const EXCEPTION_FILES = new Set(["locales/hr.ts", "src/lib/i18n/messages.hr.ts", "packages/app/src/host/student/i18n/messages.hr.ts"]);

const SKIPPED = [/^docs\//, /\.md$/, /\.generated\./, /\.(dic|aff)$/, /^scripts\/forbidden-terms\/bez-izmisljeno\.test\.ts$/];
const CODE = /\.(ts|tsx|js|jsx|mjs|cjs|json|csv|css|html|svg)$/;

function trackedFiles(): string[] {
  const listed = execFileSync("git", ["ls-files", "-z"], { cwd: REPO, maxBuffer: 1 << 28 }).toString().split("\0");
  return listed.filter((f) => f !== "" && CODE.test(f) && !SKIPPED.some((s) => s.test(f)));
}

function hits(file: string): number[] {
  let text: string;
  try {
    text = readFileSync(path.join(REPO, file), "utf8");
  } catch {
    return [];
  }
  const lines = text.split("\n");
  const found: number[] = [];
  lines.forEach((line, i) => {
    if (STEM.test(line) && !(EXCEPTION_FILES.has(file) && line.includes(EXCEPTION_SENTENCE))) found.push(i + 1);
  });
  return found;
}

describe("no fabricated-data wording in the app", () => {
  it("does not appear in sources, catalogues, fixtures or tests", () => {
    const offenders = trackedFiles().flatMap((f) => hits(f).map((line) => `${f}:${line}`));
    expect(offenders).toEqual([]);
  });

  it("keeps the GenUI sentence about false sources, exactly where it is allowed", () => {
    for (const file of EXCEPTION_FILES) {
      const text = readFileSync(path.join(REPO, file), "utf8");
      expect(text, file).toContain(EXCEPTION_SENTENCE);
    }
  });

  it("recognises the stem in every form the scan has to catch", () => {
    for (const form of ["Izmi\u0161ljeni", "izmi\u0161ljeno", "IZMI\u0160LJENA", "izmi\u0161ljam", "izmi\u0161ljati"]) {
      expect(STEM.test(form), form).toBe(true);
    }
    expect(STEM.test("probni primjer")).toBe(false);
  });
});
