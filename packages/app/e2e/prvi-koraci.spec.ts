// EF-191: on a practice assignment the left panel lists the first steps and ticks them as they are done; a graded work
// has no such list. Invented work only.
import { axe, setTheme } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;

async function open(page: import("@playwright/test").Page, isPractice: boolean) {
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    const body = response.body ? JSON.parse(String(response.body)) as { courses?: { assignments: Record<string, unknown>[] }[] } : undefined;
    if (!body?.courses?.some((c) => c.assignments)) return route.fulfill(response);
    for (const course of body.courses) for (const row of course.assignments ?? []) row.isPractice = isPractice;
    return route.fulfill({ ...response, body: JSON.stringify(body) });
  });
  await page.goto(`/aplikacija${work.path}`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
}

for (const [width, height] of [[1440, 900], [820, 1180], [390, 844]] as const) {
  test(`the first steps of a practice work at ${width}px`, async ({ page }, info) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height });
    await open(page, true);
    if (width === 820) await page.getByRole("button", { name: "Sadržaj i alati" }).click();
    if (width === 390) await page.locator("[data-dock=\"contents\"]").click();
    const steps = page.locator("[data-first-steps]");
    await expect(steps).toBeVisible();
    await expect(steps.getByRole("listitem")).toHaveCount(4);
    await steps.scrollIntoViewIfNeeded();
    if (process.env.SNIMKE) for (const theme of ["light", "dark"] as const) {
      await setTheme(page, theme);
      await page.screenshot({ path: `${process.env.SNIMKE}/koraci-${width}-${theme}.png` });
    }
    await axe(page, info, `koraci-${width}`);
  });
}

test("a graded work has no list of first steps", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, false);
  await expect(page.locator("[data-next-step]").first()).toBeAttached();
  await page.waitForLoadState("networkidle");
  await expect(page.locator("[data-first-steps]")).toHaveCount(0);
});
