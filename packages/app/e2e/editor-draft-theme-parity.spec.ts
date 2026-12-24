import { settle, type Theme } from "./a11y/check";
import { openDraft } from "./fixtures/editor-draft";
import { expect, installDefaultRoutes, test, type Page } from "./fixtures/test";

const roles = ["sample", "student", "teacher"] as const;
type Role = typeof roles[number];
const views = [{ width: 390, height: 844 }, { width: 1440, height: 900 }] as const;

async function open(page: Page, role: Role, theme: Theme, view: typeof views[number]) {
  await page.setViewportSize(role === "sample" ? views[1] : view);
  await installDefaultRoutes(page);
  await page.addInitScript((value) => {
    localStorage.setItem("ductura.theme", value);
    localStorage.setItem("ductus.sheetTheme", value);
    // The sample is the plain sheet; the pages with the title page set the faculty's own typeface (FAK-21).
    localStorage.setItem("ductura:editor:paged", "2");
  }, theme);
  if (role !== "sample") {
    await openDraft(page, role);
    await expect(page.locator("[data-work-title]")).toHaveText("Lokalni mediji i izborna kampanja");
    return;
  }
  await page.goto("/aplikacija/ogledni-rad");
  await expect(page.locator("#writing h2")).toHaveCount(7, { timeout: 20_000 });
  await page.locator('#left [data-act="settings"]').click();
  await page.locator("#themeUI").selectOption(theme);
  await page.locator("#paperUI").selectOption(theme);
  await page.locator('#modal [data-act="storeSettings"]').click();
  await expect(page.locator("#modal")).not.toBeVisible();
  await page.setViewportSize(view);
}

async function measure(page: Page, role: Role, theme: Theme) {
  const sample = role === "sample";
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  const paper = page.locator(sample ? "#paper" : "[data-work-scroll] > [data-sheet-theme]");
  await expect(paper).toHaveAttribute("data-sheet-theme", theme);
  await expect(paper.locator(sample ? "#writing p" : ".ProseMirror p").first()).toBeVisible();
  await page.evaluate(async () => { await document.fonts.ready; });
  await settle(page);
  return paper.evaluate((root, sample) => {
    const body = getComputedStyle(root.querySelector(sample ? "#writing p" : ".ProseMirror p")!);
    const title = getComputedStyle(root.querySelector("[data-work-title]")!);
    const sheet = getComputedStyle(root);
    return { paper: sheet.backgroundColor, paperInk: sheet.color, titleInk: title.color,
      titleFamily: title.fontFamily, bodyInk: body.color, bodyFamily: body.fontFamily };
  }, sample);
}

for (const theme of ["light", "dark"] as const) {
  test(`sample, student and mentor use the same manuscript palette (${theme})`, async ({ context }, info) => {
    test.setTimeout(60_000); // Six cold page loads per theme, including both viewport sizes.
    const reference = new Map<number, Awaited<ReturnType<typeof measure>>>();
    for (const role of roles) {
      for (const view of views) {
        const page = await context.newPage();
        try {
          await open(page, role, theme, view);
          const styles = await measure(page, role, theme);
          const label = `${role}-${view.width}-${theme}`;
          const screenshot = info.outputPath(`${label}.png`);
          await page.screenshot({ path: screenshot, animations: "disabled", caret: "hide" });
          await info.attach(label, { path: screenshot, contentType: "image/png" });
          if (role === "sample") reference.set(view.width, styles);
          else for (const key of Object.keys(styles) as (keyof typeof styles)[]) {
            expect.soft(styles[key], `${role}/${theme}/${view.width} ${key}`).toBe(reference.get(view.width)![key]);
          }
        } finally {
          await page.close();
        }
      }
    }
  });
}
