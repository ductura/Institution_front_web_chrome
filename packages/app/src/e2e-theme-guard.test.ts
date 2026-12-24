// The app shows its own stored theme and does not follow the browser's colour scheme (src/components/shell/theme.ts).
// A test that asks only the browser for "light" therefore checks the dark theme twice, and one that writes the
// attribute itself neither asserts it nor waits for the colours to settle. setTheme() from e2e/a11y/check.ts does both.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const E2E = fileURLToPath(new URL("../e2e/", import.meta.url));

type Kind = "browser" | "attribute" | "stored";

/** Files that may set the theme past setTheme, in which way, and why. Each of them asserts the theme it shows. */
const EXEMPT: Record<string, { kind: Kind; why: string }> = {
  "a11y/check.ts": { kind: "attribute", why: "setTheme itself" },
  "display-settings.regression.spec.ts": { kind: "browser", why: "the institution locks the theme to the system one; the test asserts data-theme" },
  "editor-draft-theme-parity.spec.ts": { kind: "stored", why: "the test is about the kept themes, of the page and of the sheet" },
  "editor-submitted-changes.spec.ts": { kind: "stored", why: "a dark page and a dark sheet, both read when the work opens" },
  "reference-report/capture.spec.ts": { kind: "stored", why: "every capture opens the page as a person with that kept theme sees it" },
  "student-task-details.spec.ts": { kind: "stored", why: "the test loads several pages and the theme has to last through all of them" },
  "work-experience.spec.ts": { kind: "stored", why: "the test is about the kept themes and that they survive a new page" },
};

const THEME_KEY = "ductura.theme";
const text = (node: ts.Node | undefined): string | undefined =>
  node && (ts.isStringLiteralLike(node) || ts.isIdentifier(node)) ? node.text : undefined;
/** The name read by `x.name` and `x["name"]`. */
const member = (node: ts.Node): string | undefined =>
  ts.isPropertyAccessExpression(node) ? node.name.text : ts.isElementAccessExpression(node) ? text(node.argumentExpression) : undefined;

/** What a node writes: the browser's colour scheme, data-theme on the page, or the theme kept in the browser. */
function kindOf(node: ts.Node): Kind | undefined {
  // Any object with a colorScheme, not only one written inside the Playwright call: options may come from a variable.
  if (ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) {
    const name = text(node.name);
    if (name === "colorScheme") return "browser";
    return name === "name" && ts.isPropertyAssignment(node) && text(node.initializer) === THEME_KEY ? "stored" : undefined;
  }
  if (ts.isCallExpression(node)) {
    const [name, first] = [member(node.expression), text(node.arguments[0])];
    if (["setAttribute", "removeAttribute", "toggleAttribute"].includes(name!) && first === "data-theme") return "attribute";
    return name === "setItem" && (first === THEME_KEY || first === "THEME_KEY") ? "stored" : undefined;
  }
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
    const { left } = node;
    const name = member(left);
    if (name === "colorScheme") return "browser";
    if (name === THEME_KEY) return "stored";
    if (name === "theme" && (ts.isPropertyAccessExpression(left) || ts.isElementAccessExpression(left))
      && member(left.expression) === "dataset") return "attribute";
  }
  return undefined;
}

/** Where a source sets the theme past setTheme, and how. */
function themeWrites(source: string): { line: number; kind: Kind }[] {
  const file = ts.createSourceFile("spec.ts", source, ts.ScriptTarget.Latest, true);
  const found: { line: number; kind: Kind }[] = [];
  const visit = (node: ts.Node): void => {
    const kind = kindOf(node);
    if (kind) found.push({ line: file.getLineAndCharacterOfPosition(node.getStart()).line + 1, kind });
    node.forEachChild(visit);
  };
  visit(file);
  return found;
}

const read = (name: string) => readFileSync(`${E2E}${name}`, "utf8");

describe("theme in e2e tests", () => {
  it("is set with setTheme and in no other way", () => {
    const files = readdirSync(E2E, { recursive: true, encoding: "utf8" }).filter((name) => /\.[cm]?[jt]sx?$/.test(name));
    expect(files.length).toBeGreaterThan(100);
    const found = files.flatMap((name) => themeWrites(read(name))
      .filter(({ kind }) => EXEMPT[name]?.kind !== kind).map(({ line, kind }) => `${name}:${line} ${kind}`));
    expect(found, "use setTheme(page, theme) from e2e/a11y/check.ts after the page has opened").toEqual([]);
  });

  it.each(Object.entries(EXEMPT))("the exemption of %s is still needed", (name, { kind }) => {
    expect(themeWrites(read(name)).map((write) => write.kind)).toContain(kind);
  });

  it.each<[string, string, [number, Kind][]]>([
    ["emulateMedia", 'await page.emulateMedia({ colorScheme: "light" });', [[1, "browser"]]],
    ["shorthand", "await page.emulateMedia({ colorScheme });", [[1, "browser"]]],
    ["over several lines", 'await page.emulateMedia({\n  reducedMotion: "reduce",\n  colorScheme: theme,\n});', [[3, "browser"]]],
    ["test.use", 'test.use({ colorScheme: "light" });', [[1, "browser"]]],
    ["a new context", 'await browser.newContext({ "colorScheme": "light" });', [[1, "browser"]]],
    ["options from a variable", 'const options = { colorScheme: "light" } as const;\nawait page.emulateMedia(options);', [[1, "browser"]]],
    ["options filled later", 'options.colorScheme = "light";', [[1, "browser"]]],
    ["the attribute", 'await html.evaluate((el, value) => el.setAttribute("data-theme", value), theme);', [[1, "attribute"]]],
    ["the attribute removed", 'document.documentElement.removeAttribute("data-theme");', [[1, "attribute"]]],
    ["dataset", 'document.documentElement.dataset.theme = "light";\nroot.dataset["theme"] = theme;', [[1, "attribute"], [2, "attribute"]]],
    ["the kept theme", 'await page.addInitScript(() => localStorage.setItem("ductura.theme", "light"));', [[1, "stored"]]],
    ["the kept theme by its constant", "window.localStorage.setItem(THEME_KEY, theme);", [[1, "stored"]]],
    ["the kept theme as a property", 'localStorage["ductura.theme"] = "light";', [[1, "stored"]]],
    ["the kept theme in storageState", 'const origins = [{ origin, localStorage: [{ name: "ductura.theme", value: "light" }] }];', [[1, "stored"]]],
    ["setTheme", 'for (const colorScheme of ["light", "dark"] as const) await setTheme(page, colorScheme);', []],
    ["reading", 'await expect(html).toHaveAttribute("data-theme", "light");\nlocalStorage.getItem("ductura.theme") === "light";\nif (root.dataset.theme === "dark") return;', []],
    ["another key and attribute", 'localStorage.setItem("ductus.sheetTheme", "dark");\nel.setAttribute("data-sheet-theme", "dark");', []],
    ["other media", 'await page.emulateMedia({ media: "print", reducedMotion: "reduce" });', []],
    ["a comment", '// page.emulateMedia({ colorScheme: "light" })', []],
  ])("recognises %s", (_name, source, writes) => {
    expect(themeWrites(source).map(({ line, kind }) => [line, kind])).toEqual(writes);
  });
});
