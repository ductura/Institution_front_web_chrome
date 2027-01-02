// WEB-1806 (M11.10): at 360 px every main screen has no horizontal scrolling,
// and the two pages of this task work there: "Prijavi problem" (no work content
// leaves the form) and "Kako Ductura radi". Over the fake institution server of
// the accessibility pass; invented data only.
import { expect, test, type Page } from "@playwright/test";

import { open } from "../../e2e/a11y/check";
import { SCREENS } from "../../e2e/a11y/screens";
import { openAccountMenu } from "../../e2e/rail-izbornik";

const WIDTH = 360;

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const screen of SCREENS) {
  test(`${screen.name}: no horizontal scrolling at ${WIDTH} px`, async ({ page }) => {
    await page.setViewportSize({ width: WIDTH, height: 740 });
    await open(page, screen);
    await expect.poll(() => overflow(page)).toBeLessThanOrEqual(0);
  });
}

test("kako Ductura radi: says what is recorded, what is not and who sees what, at 360 px", async ({ page }) => {
  await page.setViewportSize({ width: WIDTH, height: 740 });
  await open(page, { name: "kako radi", path: "/kako-radi", role: "student" });
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Kako");
  await expect(page.getByRole("heading", { name: "Što se bilježi" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Što se ne bilježi/ })).toBeVisible();
  await expect(page.getByRole("table")).toBeVisible();
  await expect.poll(() => overflow(page)).toBeLessThanOrEqual(0);
});

test("prijavi problem: the form says the work's content is not sent, and sends six keys and the request key alone", async ({ page }) => {
  await page.setViewportSize({ width: WIDTH, height: 740 });
  await open(page, { name: "moji zadaci", path: "/student/moji-zadaci", role: "student" });
  const sent: unknown[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/support/problem-report")) sent.push(request.postDataJSON());
  });
  await page.getByRole("navigation", { name: "Studentska navigacija" }).getByRole("button", { name: "Profil", exact: true }).click();
  await openAccountMenu(page);
  await page.getByRole("button", { name: "Prijavi problem" }).click();
  const dialog = page.getByRole("dialog", { name: "Prijavi problem" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Sadržaj Vašeg rada se ne šalje.")).toBeVisible();
  await expect(dialog.getByRole("textbox")).toHaveCount(1);
  await expect.poll(() => overflow(page)).toBeLessThanOrEqual(0);
  await dialog.getByRole("textbox", { name: "Opis" }).fill("Ogledni opis: gumb za spremanje ne reagira.");
  await dialog.getByRole("button", { name: "Pošalji prijavu" }).click();
  await expect.poll(() => sent.length).toBeGreaterThan(0);
  for (const body of sent) {
    expect(Object.keys(body as object).sort()).toEqual(["appVersion", "browser", "category", "description", "requestKey", "route", "syncState"]);
    // The key is random and names neither the person nor the work.
    expect((body as { requestKey: unknown }).requestKey).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  }
  // Whatever the answer, the description stays in the form unless the report was received.
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

