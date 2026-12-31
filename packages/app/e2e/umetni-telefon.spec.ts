// The phone's tool row offers the same "Umetni" list as the desktop, without pushing another button off the bar.
// At 320 px there is no room, so it is picked from "Svi alati". Invented work only.
import { axe, setTheme } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { clickBarTool } from "./fixtures/bar-tool";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;

for (const [width, redo] of [[320, false], [360, false], [383, true], [390, true]] as const) {
  test(`Umetni on the phone at ${width}px`, async ({ page }, info) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height: 844 });
    const fake = generatedServer("puno");
    await page.route("**/api/v1/**", (route) => {
      const request = route.request();
      const response = fake.answer("student", request.method(), new URL(request.url()).pathname, request.postData());
      if (response !== "hang") return route.fulfill(response);
    });
    await page.goto(`/aplikacija${work.path}`);
    await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);

    const bar = page.locator("[data-student-tools]");
    const insert = bar.locator('button[data-tool="insert"]');
    for (const name of ["Poništi", ...(redo ? ["Ponovi"] : []), "Podebljano", "Kurziv", "Svi alati i naredbe", "Fokus"]) {
      await expect(bar.getByRole("button", { name, exact: true })).toBeVisible();
    }
    if (process.env.SNIMKE && width !== 383) for (const theme of ["light", "dark"] as const) {
      await setTheme(page, theme);
      await page.screenshot({ path: `${process.env.SNIMKE}/traka-${width}-${theme}.png` });
    }
    if (width >= 360) {
      const box = (await insert.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      await insert.focus();
      await page.keyboard.press("Enter");
    } else await clickBarTool(page, "insert", /^Umetni\b/u);

    const list = page.getByRole("dialog", { name: "Umetni", exact: true });
    await expect(list.getByRole("button", { name: "Novo poglavlje", exact: true })).toBeVisible();
    await expect(list.getByText("Kostur novog rada…", { exact: true })).toBeVisible();
    if (process.env.SNIMKE && width !== 383) for (const theme of ["light", "dark"] as const) {
      await setTheme(page, theme);
      await page.screenshot({ path: `${process.env.SNIMKE}/umetni-popis-${width}-${theme}.png` });
    }
    await axe(page, info, `umetni-${width}`);
  });
}
