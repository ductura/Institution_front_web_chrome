import { expect, test, type Page } from "./fixtures/test";
import { skipGuide } from "./fixtures/guide";
import { settle } from "./a11y/check";
import { DOKUMENT_T1 } from "../test-fakes/viz-predaja";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

async function open(page: Page, role: "student" | "teacher" | "sample") {
  await page.setViewportSize({ width: 1440, height: 844 });
  if (role === "sample") {
    await page.goto("/aplikacija/ogledni-rad");
    await expect(page.locator("#writing h2").first()).toBeVisible();
    return;
  }
  const server = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", route => {
    const req = route.request();
    const result = server.answer(role, req.method(), new URL(req.url()).pathname, req.postData());
    return result === "hang" ? undefined : route.fulfill(result);
  });
  if (role === "teacher") {
    await page.goto(`/aplikacija/nastavnik/rad/${DOKUMENT_T1}`);
    await expect(page.locator("header[data-teacher-live]")).toBeVisible();
  } else {
    await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
    await skipGuide(page);
    await expect(page.locator("article[data-paged] .ProseMirror")).toBeVisible();
  }
}

test("paper geometry follows the sample for the default A4 editor and the teacher draft", async ({ page }, info) => {
  test.setTimeout(120_000);
  const reference = new Map<number, number[]>();
  for (const role of ["sample", "student", "teacher"] as const) {
    await open(page, role);
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await page.evaluate(async () => { await document.fonts.ready; });
      await settle(page);
      const metrics = await page.locator("[data-work-scroll] > [data-sheet-theme]").evaluate(el => {
        const { left, top, width } = el.getBoundingClientRect();
        return [left, top, width];
      });
      if (role === "sample") reference.set(width, metrics);
      else for (const [i, expected] of reference.get(width)!.entries()) {
        expect.soft(Math.abs(metrics[i]! - expected), `${role} ${width} ${["left", "top", "width"][i]}`).toBeLessThanOrEqual(1);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: info.outputPath(`${role}-${width}.png`), animations: "disabled" });
    }
  }
});
