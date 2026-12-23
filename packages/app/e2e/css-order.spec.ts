import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

/* The build orders the CSS of modules by what every page imports, so a new import on one page can swap two modules on another.
   A page must look the same in any order: each module's rules are moved to the end in turn, and nothing may move or resize. */

const FIRST = "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e661";
const SECOND = "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e662";
const institution = { slug: "izm", displayName: "Ogledni fakultet" };

async function openThresholds(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: me({ roles: ["institution_admin"], displayName: "Ana Ogledna", institution }) }));
  await page.route(/origin-thresholds-v2/, (route) =>
    route.fulfill({ json: { thresholds: [{ origin: "pasted_unknown", thresholdPercent: 15, strictness: "soft" }] } }));
  await page.goto("/aplikacija/ustanova/pragovi-podrijetla");
  await expect(page.locator("[data-origin]")).toHaveCount(6);
}

async function openTasks(page: Page) {
  await page.clock.setFixedTime(new Date("2026-11-22T10:00:00Z"));
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: me({ roles: ["student"], displayName: "Iva Ogledna", institution }) }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({ json: { courses: [{
    id: "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d61", name: "Ogledni kolegij", academicYear: "2026/2027", assignments: [
      { id: FIRST, title: "Esej o oglednom gradu", dueAt: "2026-11-22T20:00:00.000Z", noticeFirst: false, workType: "short_paper" },
      { id: SECOND, title: "Sažetak oglednog članka", dueAt: "2026-11-23T08:00:00.000Z", noticeFirst: false, workType: "essay" },
    ],
  }] } }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({ json: { assignments: [
    { assignmentId: FIRST, workState: "not_started" }, { assignmentId: SECOND, workState: "not_started" },
  ] } }));
  await page.route("**/api/v1/student/assignment-submissions", (route) => route.fulfill({ json: { assignments: [] } }));
  await page.route("**/api/v1/student/assignments/*/deadline-extensions", (route) => route.fulfill({ json: { extensions: [] } }));
  await page.goto("/aplikacija/student/moji-zadaci");
  await expect(taskRow(page)).toBeVisible();
}

const taskRow = (page: Page) => page.getByRole("listitem").filter({ hasText: "Sažetak oglednog članka" }).last();

/** Moves each CSS module's rules to the end in turn; returns how many modules there were and every box that changed. */
async function reorder(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate(() => {
    const elements = [...document.querySelectorAll("main *")];
    const boxes = () => elements.map((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return [x, y + scrollY, width, height].map((value) => Math.round(value * 10) / 10).join(" ");
    });
    // A class of a CSS module is built as <six characters of the file>_<name>.
    const moduleOf = (selector: string) => /\.(_?[A-Za-z0-9-]{6})_[A-Za-z]/.exec(selector.replace(/\\/g, ""))?.[1];
    const modules = new Map<string, string[]>();
    const collect = (rules: CSSRuleList, wrap: (css: string) => string) => {
      for (const rule of rules) {
        if (rule instanceof CSSStyleRule) {
          const name = moduleOf(rule.selectorText);
          if (name) modules.set(name, [...(modules.get(name) ?? []), wrap(rule.cssText)]);
        } else if (rule instanceof CSSMediaRule) collect(rule.cssRules, (css) => wrap(`@media ${rule.conditionText}{${css}}`));
        else if (rule instanceof CSSContainerRule) collect(rule.cssRules, (css) => wrap(`@container ${rule.conditionText}{${css}}`));
        else if (rule instanceof CSSSupportsRule) collect(rule.cssRules, (css) => wrap(`@supports ${rule.conditionText}{${css}}`));
        else if (rule instanceof CSSLayerBlockRule) collect(rule.cssRules, (css) => wrap(`@layer ${rule.name}{${css}}`));
      }
    };
    for (const sheet of document.styleSheets) collect(sheet.cssRules, (css) => css);

    const before = boxes();
    const changed: string[] = [];
    for (const [name, rules] of modules) {
      const last = new CSSStyleSheet();
      last.replaceSync(rules.join("\n"));
      document.adoptedStyleSheets = [last];
      boxes().forEach((box, index) => {
        if (box !== before[index]) changed.push(`${name} last: ${elements[index]!.tagName}.${elements[index]!.className} ${before[index]} -> ${box}`);
      });
      document.adoptedStyleSheets = [];
    }
    return { modules: modules.size, changed };
  });
}

for (const width of [390, 1280]) {
  test(`origin thresholds look the same in any order of the CSS modules at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openThresholds(page);
    if (width === 390) {
      const row = page.locator("[data-origin]").first();
      expect((await row.locator("[data-wide]").boundingBox())?.width).toBe(140);
    }
    const result = await reorder(page);
    expect(result.modules).toBeGreaterThan(5);
    expect(result.changed).toEqual([]);
  });

  test(`the student's tasks look the same in any order of the CSS modules at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openTasks(page);
    if (width === 1280) {
      const pin = await taskRow(page).locator("button:has([data-art='pin'])").boundingBox();
      expect([pin?.width, pin?.height]).toEqual([40, 40]);
    }
    const result = await reorder(page);
    expect(result.modules).toBeGreaterThan(5);
    expect(result.changed).toEqual([]);
  });
}
