// The app shows its own stored theme and does not follow the browser's colour scheme (src/components/shell/theme.ts).
// A test that asks only the browser for "light" therefore checks the dark theme twice. setTheme() from
// e2e/a11y/check.ts switches the theme on the page and asserts it.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const E2E = fileURLToPath(new URL("../e2e/", import.meta.url));

/** Files that may set the browser's colour scheme, and why. */
const EXEMPT: Record<string, string> = {
  "display-settings.regression.spec.ts": "the institution locks the theme to the system one; the test asserts data-theme",
  "faculty-settings.spec.ts": "moves to setTheme in its own pull request (#2993); drop this line once that is in main",
};

/** The Playwright calls that take a colour scheme as an option. */
const CALLS = new Set(["emulateMedia", "newContext", "newPage", "launchPersistentContext", "use"]);

/** Lines on which a Playwright call sets the browser's colour scheme. */
function browserSchemes(source: string): number[] {
  const file = ts.createSourceFile("spec.ts", source, ts.ScriptTarget.Latest, true);
  const lines: number[] = [];
  const visit = (node: ts.Node, inCall: boolean): void => {
    if (inCall && (ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node))
      && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name)) && node.name.text === "colorScheme")
      lines.push(file.getLineAndCharacterOfPosition(node.getStart()).line + 1);
    const call = ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && CALLS.has(node.expression.name.text);
    node.forEachChild((child) => visit(child, inCall || call));
  };
  visit(file, false);
  return lines;
}

describe("theme in e2e tests", () => {
  it("is set with setTheme, not with the browser's colour scheme", () => {
    const files = readdirSync(E2E, { recursive: true, encoding: "utf8" }).filter((name) => /\.[cm]?[jt]sx?$/.test(name));
    expect(files.length).toBeGreaterThan(100);
    const found = files.filter((name) => !(name in EXEMPT))
      .flatMap((name) => browserSchemes(readFileSync(`${E2E}${name}`, "utf8")).map((line) => `${name}:${line}`));
    expect(found, "use setTheme(page, theme) from e2e/a11y/check.ts after the page has opened").toEqual([]);
  });

  it.each([
    ["emulateMedia", 'await page.emulateMedia({ colorScheme: "light" });', [1]],
    ["shorthand", "await page.emulateMedia({ colorScheme });", [1]],
    ["over several lines", 'await page.emulateMedia({\n  reducedMotion: "reduce",\n  colorScheme: theme,\n});', [3]],
    ["test.use", 'test.use({ colorScheme: "light" });', [1]],
    ["a new context", 'await browser.newContext({ "colorScheme": "light" });', [1]],
    ["setTheme", 'for (const colorScheme of ["light", "dark"] as const) await setTheme(page, colorScheme);', []],
    ["other media", 'await page.emulateMedia({ media: "print", reducedMotion: "reduce" });', []],
    ["a comment", '// page.emulateMedia({ colorScheme: "light" })', []],
  ])("recognises %s", (_name, source, lines) => {
    expect(browserSchemes(source)).toEqual(lines);
  });
});
