// IDE-S8: the student's own list in the window that sends a revision is kept between sends, its ticks are not, and it never
// stops the sending. The work and every identifier are invented; the server is the VIZ "puno" scenario.
import AxeBuilder from "@axe-core/playwright";
import { setTheme } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { startWithEditorPanel } from "./open-editor-panel";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

const SHOTS = process.env.SNIMKE;

async function openSend(page: Page, width: number) {
  if (width <= 640) await page.locator('[data-student-dock=""] [data-dock="mentor"]').click();
  else if (width <= 900) await page.getByRole("button", { name: "Mentor", exact: true }).click();
  await page.getByRole("tab", { name: /^Rad/ }).click();
  await page.getByRole("button", { name: /^Pošalji doradu/ }).first().click();
  return page.getByRole("dialog", { name: "Pošalji doradu na pregled" });
}

for (const width of [1440, 820, 390]) {
  for (const theme of ["light", "dark"] as const) {
    test(`IDE-S8: moj popis prije slanja (${width} px, ${theme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const server = generatedServer("puno");
      await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
      await page.route("**/api/v1/**", (route) => {
        const req = route.request();
        const result = server.answer("student", req.method(), new URL(req.url()).pathname, req.postData() ?? undefined);
        if (result === "hang") return undefined;
        return route.fulfill(result);
      });
      await startWithEditorPanel(page);
      await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
      await skipGuide(page);
      await setTheme(page, theme);

      let dialog = await openSend(page, width);
      const list = () => dialog.getByRole("region", { name: "Moj popis prije slanja" });
      const input = () => list().getByRole("textbox", { name: "Nova stavka" });
      // Keyboard alone adds an item and keeps the focus in the field.
      await input().fill("Provjeri sažetak");
      await input().press("Enter");
      await expect(input()).toBeFocused();
      await input().fill("Brojke u tablicama odgovaraju tekstu i imaju mjerne jedinice");
      await input().press("Enter");
      const first = list().getByRole("checkbox", { name: "Provjeri sažetak" });
      await first.check();

      // The whole window stays on the screen.
      const box = (await dialog.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.y + box.height).toBeLessThanOrEqual(900);
      const { violations } = await new AxeBuilder({ page }).include("dialog[open]").analyze();
      expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/popis-prije-slanja-${width}-${theme}.png` });

      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      dialog = await openSend(page, width);
      await expect(first).not.toBeChecked();
      await list().getByRole("button", { name: "Ukloni: Provjeri sažetak" }).click();
      await expect(first).toHaveCount(0);
      await expect(input()).toBeFocused();
      // An unticked item never stops the sending.
      await expect(dialog.getByRole("button", { name: "Pošalji", exact: false }).last()).toBeEnabled();
    });
  }
}
