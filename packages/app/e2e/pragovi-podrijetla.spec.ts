// ARH-E5 (D-298): the faculty's origin thresholds, read and written through the v2 routes.
import AxeBuilder from "@axe-core/playwright";

import { setTheme, settle } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const PATH = "/aplikacija/ustanova/pragovi-podrijetla";
type Row = { origin: string; thresholdPercent: number; strictness: string };

/** A small server: a written threshold comes back on the next read, a removed one does not. */
async function fake(page: Page, stored: Row[], role = "institution_admin") {
  const writes: string[] = [];
  const rows = new Map(stored.map((row) => [row.origin, row]));
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: me({ roles: [role], displayName: "Ana Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } }) }));
  await page.route(/\/api\/v1\/institution\/origin-thresholds-v2(\/|\?|$)/, (route) => {
    const request = route.request();
    const origin = new URL(request.url()).pathname.split("/origin-thresholds-v2/")[1];
    if (origin === undefined) return route.fulfill({ json: { thresholds: [...rows.values()] } });
    if (request.method() === "DELETE") {
      writes.push(`DELETE ${origin}`);
      rows.delete(origin);
      return route.fulfill({ status: 204 });
    }
    const body = request.postDataJSON() as Omit<Row, "origin">;
    writes.push(`${request.method()} ${origin} ${body.thresholdPercent} ${body.strictness}`);
    rows.set(origin, { origin, ...body });
    return route.fulfill({ json: { changed: true } });
  });
  return writes;
}
const axe = async (page: Page) => {
  // The rows fade in; the contrast is measured once they stand.
  await settle(page);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
};
const PASTED: Row = { origin: "pasted_unknown", thresholdPercent: 15, strictness: "soft" };

for (const width of [390, 1280]) for (const colorScheme of ["light", "dark"] as const) {
  test(`administrator upisuje i uklanja prag, ${width} px, ${colorScheme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const writes = await fake(page, [PASTED]);
    await page.goto(PATH);
    const imported = page.locator('[data-origin="imported_file"]');
    const save = page.getByRole("button", { name: "Spremi", exact: true });
    await expect(page.locator("[data-origin]")).toHaveCount(5);
    await expect(imported).toContainText("Bez praga");
    await setTheme(page, colorScheme);
    await axe(page);
    // Nothing to save until a value changes.
    await expect(save).toHaveCount(0);

    // A percent that is not a whole number from 0 to 100 stays in the browser, and the field says why.
    await imported.getByRole("textbox").fill("130");
    await imported.getByRole("combobox").selectOption("hard");
    await save.click();
    await expect(imported.getByRole("textbox")).toBeFocused();
    await expect(imported).toContainText("Upišite cijeli broj od 0 do 100.");
    await axe(page);
    expect(writes).toEqual([]);

    await imported.getByRole("textbox").fill("40");
    await save.click();
    await expect(page.getByText("Prag je spremljen na poslužitelju.")).toBeVisible();
    await expect(imported).toContainText("40 %, strogi");
    await expect(save).toHaveCount(0);

    await page.locator('[data-origin="pasted_unknown"]').getByRole("button", { name: /^Ukloni prag/ }).click();
    await expect(page.locator('[data-origin="pasted_unknown"]')).toContainText("Bez praga");
    expect(writes).toEqual(["PUT imported_file 40 hard", "DELETE pasted_unknown"]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });
}

test("D-343, D-345: prag koji stariji poslužitelj još vraća za tipkano i nepoznat unos nema redak, a ostali rade", async ({ page }) => {
  const writes = await fake(page, [PASTED, { origin: "typed", thresholdPercent: 90, strictness: "hard" }, { origin: "unknown_input", thresholdPercent: 20, strictness: "hard" }]);
  await page.goto(PATH);
  await expect(page.locator("[data-origin]")).toHaveCount(5);
  await expect(page.locator('[data-origin="typed"], [data-origin="unknown_input"]')).toHaveCount(0);
  const pasted = page.locator('[data-origin="pasted_unknown"]');
  await expect(pasted).toContainText("15 %, blagi");
  await axe(page);
  await pasted.getByRole("button", { name: /^Ukloni prag/ }).click();
  await expect(pasted).toContainText("Bez praga");
  expect(writes).toEqual(["DELETE pasted_unknown"]);
});

test("nastavnik ne vidi pragove fakulteta", async ({ page }) => {
  await fake(page, [PASTED], "teacher");
  await page.goto(PATH);
  // The page has answered before the absence is checked.
  await expect(page.getByRole("main")).toBeVisible();
  await settle(page);
  await expect(page.locator("[data-origin]")).toHaveCount(0);
});
