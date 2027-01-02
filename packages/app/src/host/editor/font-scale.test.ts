import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

// The interface is written with one scale: --fs-* sizes, three weights and the interface family. The letters on
// the sheet (the work, its tables, cover page and citations) follow the faculty's rules and are left out.
const root = join(import.meta.dirname, "../../../../..");
const DIRS = ["src", "packages/app/src", "packages/ui/src"];
/**
 * Left out: the pages of a work and print, the replay (its own task), stylesheets ported from a prototype by a script,
 * the tokens and fonts themselves, and the reading and display settings.
 */
const SKIPPED = /node_modules|teacher\/n09\/|components\/replay\/|uzor\/|ui\/src\/(tokens|fonts)\/|reading-font|appearance-settings|WeekPrint|work-paper\/Paper|n06\/paper|ReplayOpenings/u;

/** The public page keeps its fluid display headings. */
const LANDING = /public\/landing\//u;
const SHEET_FILES = /(SheetAbbreviations|SheetLiterature|Paged|FacultyCoverPage|SheetToc|CoverPage)\.module\.css$|(table-sheet|citation-labels|text-size|caption|formula|long-text|sentence-preview)\.css$/u;
/** The editor draws small previews of the sheet with its own page and cover classes. */
const EDITOR_PREVIEW = /\.preview\b|\.page\b|\.cover\b/u;
const EDITOR = /(components|host)\/editor\//u;
const SHEET_SELECTOR = /\.ProseMirror|\.editor-surface|\.manuscript|\.quote\b|blockquote|\.excerpt|\.sideCell|\.paper\b|\.sheet(?![-\w])|@font-face|\.paper:not\(\[data-cover\]\) \.byline|\.kind\b|\.byline\b/u;
const SHEET_IN_SHARED_FILES = /(prototype-look\.css|EditorPage\.module\.css)$/u;
/** Text set in the face of the work; the editor also shows the work in a plain serif. */
const DOCUMENT_FONT = /ff-manuscript|ff-reading|ff-mono|Times|--pg|cqw|--tz/u;
const EDITOR_DOCUMENT_FONT = /Newsreader|(?<!sans-)serif\b/u;
/** Screens that show a work, a transcript or an answer as its own page keep the letters of that page. */
const WORK_TEXT: [RegExp, RegExp][] = [
  [/submission\/steps\/flow\.module\.css$/u, /\.work(?![-\w])|\.work(Course|Title)\b/u],
  [/teacher\/n05\/fast\.module\.css$/u, /\.document\b/u],
  [/student\/sheet\/sheet\.module\.css$/u, /\.plain\b/u],
  [/lekta\/tool\/tool\.module\.css$/u, /\.work \.page/u],
  [/qual-coding\/QualCodingPage\.module\.css$/u, /\.line p\b/u],
  [/qual-materials\/QualMaterialsPage\.module\.css$/u, /(^|\s)\.text$/u],
  [/questionnaire\/QuestionnairePage\.module\.css$/u, /(^|\s)\.answer$/u],
];
/** A field under 16 px makes iOS zoom the page on focus. */
const IOS_FIELD = /^(16px|1rem|max\((1rem, ?16px|16px, ?1rem|16px, ?var\(--fs-[\w-]+\))\))$/u;
const FIELD = /input|textarea|select|\.field\b|\.note\b|\.step(Day|Input)\b/u;

/** --dens-text is the reader's density setting; its own values are on the scale. */
const SIZE = /^(var\(--fs-[\w-]+\)|var\(--dens-text(, var\(--fs-ui\))?\)|var\(--sf-fs\)|inherit|0)$/u;
/** --err-weight is the theme's 400 or 600. */
const WEIGHT = /^(400|500|600|var\(--err-weight\)|inherit)$/u;
const SHORTHAND = /^(inherit|(italic )?([456]00 )?(var\(--fs-[\w-]+\)|var\(--dens-text).*|var\(--oznaka\))$/u;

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
    if (EDITOR.test(file) && EDITOR_PREVIEW.test(selector)) continue;
    if (SHEET_FILES.test(file) || SHEET_SELECTOR.test(selector) || DOCUMENT_FONT.test(family)) continue;
    if (EDITOR.test(file) && EDITOR_DOCUMENT_FONT.test(family)) continue;
    if (SHEET_IN_SHARED_FILES.test(file) && /\.sheet(?![-\w])/u.test(selector)) continue;
    if (WORK_TEXT.some(([inFile, rule]) => inFile.test(file) && rule.test(selector))) continue;
    for (const [, property, raw] of body.matchAll(/(?<![\w-])(font(?:-size|-weight|-family)?)\s*:\s*([^;}]+)/gu)) {
      const value = raw!.replace("!important", "").trim();
      if (LANDING.test(file) && /(clamp|min)\(/u.test(value)) continue;
      const bad = property === "font-size" ? !SIZE.test(value) && !(FIELD.test(selector) && IOS_FIELD.test(value))
        : property === "font-weight" ? !WEIGHT.test(value)
        : property === "font" ? !SHORTHAND.test(value) && !(FIELD.test(selector) && /^(400 )?(1rem|16px)\//u.test(value))
        : /Instrument|Ductura UI/u.test(value);
      if (bad) found.push(`${file} | ${selector} | ${property}: ${value}`);
    }
  }
  return found;
}

const cssFiles = DIRS.flatMap((dir) => readdirSync(join(root, dir), { recursive: true, encoding: "utf8" })
  .filter((name) => name.endsWith(".css")).map((name) => join(root, dir, name)))
  .filter((file) => !SKIPPED.test(file.split(sep).join("/")));

describe("the application's type scale", () => {
  it("has no size or weight off the scale outside the sheet", () => {
    expect(cssFiles.length).toBeGreaterThan(400);
    expect(cssFiles.flatMap((file) => offScale(relative(root, file).split(sep).join("/"), readFileSync(file, "utf8")))).toEqual([]);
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
