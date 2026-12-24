// ARH-E5 (D-298): the institution level of the settings, for the institution's administrator.
import AxeBuilder from "@axe-core/playwright";

import vectors from "../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import { setTheme, settle } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const PATH = "/aplikacija/ustanova/postavke-fakulteta/zadane-vrijednosti";
const CATALOGUE = (vectors as { route: string; name: string; response: { body?: unknown } }[]).find((v) => v.route === "settings.catalogue.get" && v.name === "catalogue")!.response.body;
type Put = { key: string; value: unknown; locked: boolean };

/** A small server: a saved row comes back on the next read. */
async function fake(page: Page, role = "institution_admin") {
  const puts: Put[] = [];
  const rows = new Map<string, Put>();
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: me({ roles: [role], displayName: "Ana Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } }) }));
  await page.route("**/api/v1/settings/catalogue", (route) => route.fulfill({ json: CATALOGUE }));
  await page.route(/\/api\/v1\/settings\/values(\?|$)/, (route) => {
    if (route.request().method() === "PUT") {
      const put = route.request().postDataJSON() as Put;
      puts.push(put);
      if (put.value === null) rows.delete(put.key); else rows.set(put.key, put);
      return route.fulfill({ json: { key: put.key, value: put.value, bound: put.locked ? { locked: true } : null, changed: true } });
    }
    const values = [...rows.values()].map(({ key, value, locked }) => ({ key, value, bound: locked ? { locked: true } : null, updatedAt: "2026-12-01T10:00:00.000Z" }));
    return route.fulfill({ json: { level: "institution", course: null, values, inherited: [] } });
  });
  return puts;
}
const axe = async (page: Page) => {
  // The rows fade in; the contrast is measured once they stand.
  await settle(page);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
};

for (const width of [390, 1280]) for (const colorScheme of ["light", "dark"] as const) {
  test(`administrator postavlja stil citiranja i zaključava postavku, ${width} px, ${colorScheme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const puts = await fake(page);
    await page.goto(PATH);
    const style = page.locator('[data-setting="citation.style"]');
    await expect(style.getByRole("combobox")).toHaveValue("fpzg");
    await setTheme(page, colorScheme);
    await axe(page);
    // Nothing to save until the value changes.
    await expect(page.getByRole("button", { name: "Spremi", exact: true })).toHaveCount(0);
    await style.getByRole("combobox").selectOption("apa");
    await style.getByRole("button", { name: "Spremi" }).click();
    await expect(style.getByRole("status")).toHaveText("Spremljeno na poslužitelju.");
    await expect(style).toContainText("Postavio fakultet.");

    await page.getByRole("button", { name: "Zaključaj: Vremenska zona" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("brišu se");
    await axe(page);
    await dialog.getByRole("button", { name: "Zaključaj i obriši odabire" }).click();
    await expect(page.getByRole("button", { name: "Otključaj: Vremenska zona" })).toBeVisible();
    expect(puts.map(({ key, locked }) => ({ key, locked }))).toEqual([{ key: "citation.style", locked: false }, { key: "locale.time_zone", locked: true }]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });
}

test("poveznica sa stranice postavki fakulteta vodi na zadane postavke", async ({ page }) => {
  await fake(page);
  await page.goto("/aplikacija/ustanova/postavke-fakulteta");
  await page.getByRole("link", { name: "Zadane postavke fakulteta" }).first().click();
  await expect(page).toHaveURL(new RegExp(`${PATH}$`));
});

test("nastavnik ne vidi zadane postavke", async ({ page }) => {
  await fake(page, "teacher");
  await page.goto(PATH);
  await expect(page.locator("[data-setting]")).toHaveCount(0);
});
