import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

// The editor's chrome is written with one scale: --fs-* sizes, three weights and the interface family. The letters on
// the sheet (the work, its tables, cover page and citations) follow the faculty's rules and are left out.
const root = join(import.meta.dirname, "../../../../..");
const DIRS = ["src/components/editor", "packages/app/src/host/editor"];

const SHEET_FILES = /(SheetAbbreviations|SheetLiterature|Paged|FacultyCoverPage|SheetToc|CoverPage)\.module\.css$|(table-sheet|citation-labels|text-size|caption|formula|long-text|sentence-preview)\.css$/u;
const SHEET_SELECTOR = /\.ProseMirror|\.editor-surface|\.manuscript|\.quote\b|blockquote|\.excerpt|\.preview\b|\.page\b|\.cover\b|\.sideCell|@font-face|\.paper:not\(\[data-cover\]\) \.byline|\.kind\b|\.byline\b/u;
const SHEET_IN_SHARED_FILES = /(prototype-look\.css|EditorPage\.module\.css)$/u;
const DOCUMENT_FONT = /ff-manuscript|ff-reading|ff-mono|Newsreader|Times|(?<!sans-)serif\b|--pg|cqw|--tz/u;
/** A field under 16 px makes iOS zoom the page on focus. */
const IOS_FIELD = /^(16px|1rem|max\((1rem, ?16px|16px, ?1rem)\))$/u;
const FIELD = /input|textarea|select|\.field\b|\.note\b/u;

const SIZE = /^(var\(--fs-[\w-]+\)|inherit|0)$/u;
const WEIGHT = /^(400|500|600|inherit)$/u;
const SHORTHAND = /^(inherit|(italic )?([456]00 )?var\(--fs-[\w-]+\).*)$/u;

function offScale(file: string, css: string): string[] {
  const clean = css.replace(/\/\*[\s\S]*?\*\//gu, "");
  const found: string[] = [];
  const open: string[] = [];
  let last = 0;
  for (let i = 0; i < clean.length; i += 1) {
    if (clean[i] === "{") {
      open.push(clean.slice(last, i).split(/[;{}]/u).at(-1)!.trim());
      last = i + 1;
      continue;
    }
    if (clean[i] !== "}") continue;
    const body = clean.slice(last, i);
    const selector = open.join(" ");
    open.pop();
    last = i + 1;
    const family = [...body.matchAll(/(?<![\w-])font(?:-family|-size)?\s*:\s*([^;}]+)/gu)].map((m) => m[1]).join(";")
      .replaceAll("sans-serif", "").replace(/var\(--ff-(display|ui)\b[^)]*\)/gu, "");
    if (SHEET_FILES.test(file) || SHEET_SELECTOR.test(selector) || DOCUMENT_FONT.test(family)) continue;
    if (SHEET_IN_SHARED_FILES.test(file) && /\.sheet(?![-\w])/u.test(selector)) continue;
    for (const [, property, raw] of body.matchAll(/(?<![\w-])(font(?:-size|-weight|-family)?)\s*:\s*([^;}]+)/gu)) {
      const value = raw!.replace("!important", "").trim();
      const bad = property === "font-size" ? !SIZE.test(value) && !(FIELD.test(selector) && IOS_FIELD.test(value))
        : property === "font-weight" ? !WEIGHT.test(value)
        : property === "font" ? !SHORTHAND.test(value)
        : /Instrument|Ductura UI/u.test(value);
      if (bad) found.push(`${file} | ${selector} | ${property}: ${value}`);
    }
  }
  return found;
}

const cssFiles = DIRS.flatMap((dir) => readdirSync(join(root, dir), { recursive: true, encoding: "utf8" })
  .filter((name) => name.endsWith(".css")).map((name) => join(root, dir, name)));

describe("the editor's type scale", () => {
  it("has no size or weight off the scale in the editor's chrome", () => {
    expect(cssFiles.length).toBeGreaterThan(100);
    expect(cssFiles.flatMap((file) => offScale(relative(root, file), readFileSync(file, "utf8")))).toEqual([]);
  });

  it("catches a new size, weight or family, and leaves the sheet alone", () => {
    const off = (css: string) => offScale("a.module.css", css).length;
    expect(off(".a { font-size: 13px; }")).toBe(1);
    expect(off("@media (max-width: 40px) { .a { font-weight: 560; } }")).toBe(1);
    expect(off('.a { font: 600 .84rem/1.2 var(--ff-ui); }')).toBe(1);
    expect(off('.a { font-family: Instrument, sans-serif; }')).toBe(1);
    expect(off(".a { font: 500 var(--fs-ui)/1.3 var(--ff-ui); font-weight: 600; }")).toBe(0);
    expect(off(".a .ProseMirror p { font-size: 12pt; }")).toBe(0);
    expect(off(".a select { font-size: 16px; }")).toBe(0);
    expect(off(".a h2 { font-size: 16px; }")).toBe(1);
  });
});
