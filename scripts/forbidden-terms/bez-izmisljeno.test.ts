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
const ASCII_STEM = new RegExp(["izmi", "slj"].join(""), "i");
const EXCEPTION_SENTENCE = ["dijelom ili u potpunosti izmi", "šljeni"].join("");
// FAK-10 (D-340): only version 2 of the notice, which students have confirmed, quotes it.
const EXCEPTION_FILES = new Set(["src/components/student/obavijest/notice-tools.ts"]);

// Copies of server contract vectors and recorded golden vectors. They must stay byte-equal to the server's until
// BEZ-IZMISLJENO-SRV lands and the generated contract is regenerated (never by hand); then this list shrinks to nothing.
const SERVER_VECTOR_COPIES = new Set([
  "packages/app/src/host/student/rubric/grade-publication.dom.test.ts",
  "src/client/input-rhythm.test.ts",
  "src/client/student-assignments.test.ts",
  "src/components/student/fixtures/student.assignments.get.json",
  "src/components/support/fixtures/support.problem-report.post.json",
  "packages/editor-core/src/document/document/edit-step.vectors.json",
  "packages/editor-core/src/document/document/golden-vectors-v3.json",
  "packages/editor-core/src/document/forensics/golden-vectors/evidence-v2.json",
  "packages/editor-core/src/slides/golden-vectors-v1.json",
]);

// Lines of e2e specs and helpers that quote text of the generated contract vectors (fake servers answer with it).
// Exact trimmed lines, per file, not whole files: any other line of these files is checked like the rest. They go
// with the vector copies above once the contract is regenerated.
const VECTOR_QUOTING: Readonly<Record<string, readonly string[]>> = JSON.parse(
  readFileSync(path.join(REPO, "scripts/forbidden-terms/bez-izmisljeno-vektori.json"), "utf8"),
) as Record<string, string[]>;

// Vendored Lekta pin (LEKTA-PIN.json): its files change only through the pin, so they are read there, not here.
const SKIPPED = [/^docs\//, /\.md$/, /\.generated\./, /\.(dic|aff)$/, /^scripts\/forbidden-terms\/bez-izmisljeno[.-]/, /^packages\/lekta\/(src|tests|data)\//];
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
  if (SERVER_VECTOR_COPIES.has(file)) return [];
  // Fast path: most files hold no stem at all, skip the line scan for them.
  if (!STEM.test(text) && !ASCII_STEM.test(text) && !/\\u0161|%C5%A1/i.test(text)) return [];
  const quoted = new Set(VECTOR_QUOTING[file] ?? []);
  // Escaped spellings ("\u0161", "%C5%A1") are the same word.
  const lines = text.replace(/\\u0161/gi, "\u0161").replace(/%C5%A1/gi, "\u0161").split("\n");
  const found: number[] = [];
  lines.forEach((line, i) => {
    if ((STEM.test(line) || (file.startsWith("catalog/src/") && ASCII_STEM.test(line))) && !(EXCEPTION_FILES.has(file) && line.includes(EXCEPTION_SENTENCE)) && !quoted.has(line.trim())) found.push(i + 1);
  });
  return found;
}

describe("no fabricated-data wording in the app", () => {
  it("does not appear in sources, catalogues, fixtures or tests", () => {
    const offenders = trackedFiles().flatMap((f) => hits(f).map((line) => `${f}:${line}`));
    expect(offenders).toEqual([]);
  }, 60_000);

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
    expect(STEM.test("ogledni primjer")).toBe(false);
  });
});
