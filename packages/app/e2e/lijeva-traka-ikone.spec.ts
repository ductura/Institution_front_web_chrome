// The bar of icons at the foot of the left column: its labels keep apart, and an open row's parts ("Što sada" first) start under it
// instead of over it, also when they are taller than the room the bar is given. A phone has rows that open pages instead of the bar.
import { setTheme } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;

for (const [width, height] of [[1440, 900], [820, 700], [390, 844]] as const) {
  test(`the icon bar and its open row do not overlap at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const fake = generatedServer("puno");
    await page.route("**/api/v1/**", (route) => {
      const request = route.request();
      const response = fake.answer("student", request.method(), new URL(request.url()).pathname, request.postData());
      if (response !== "hang") return route.fulfill(response);
    });
    await page.goto(`/aplikacija${work.path}`);
    await expect(page.locator(".ProseMirror").first()).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    if (width <= 820) await page.getByRole("button", { name: "Sadržaj i alati" }).click();
    const bar = page.locator("[data-rail-sections]").filter({ visible: true });
    const shoot = async () => {
      if (process.env.SNIMKE) for (const theme of ["light", "dark"] as const) {
        await setTheme(page, theme);
        await page.screenshot({ path: `${process.env.SNIMKE}/traka-${width}-${theme}.png` });
      }
    };
    if (width === 390) {
      await expect(bar.getByRole("button", { name: "Struktura rada" })).toBeVisible();
      return shoot();
    }
    await bar.locator('details[data-rail-group="structure"] > summary').click();
    await expect(bar.locator('[data-rail-section="next"] > summary')).toBeVisible();
    const found = await bar.evaluate((element) => {
      const text = (node: Element) => {
        const range = document.createRange();
        range.selectNodeContents(node);
        return range.getBoundingClientRect();
      };
      const entries = [...element.querySelectorAll(':scope > button[data-rail-row="find"] > span, :scope > details[data-rail-group] > summary')];
      const labels = entries.map(text);
      return {
        labelsApart: labels.every((label, at) => at === 0 || labels[at - 1]!.right <= label.left),
        barBottom: Math.max(...labels.map((label) => label.bottom)),
        firstPartTop: element.querySelector('[data-rail-section="next"]')!.getBoundingClientRect().top,
      };
    });
    expect(found.labelsApart).toBe(true);
    expect(found.firstPartTop).toBeGreaterThanOrEqual(found.barBottom);
    await shoot();
  });
}
