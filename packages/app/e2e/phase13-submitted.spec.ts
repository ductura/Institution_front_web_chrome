import { expect, test } from "./fixtures/test";
import { PREDANI_RAD } from "../test-fakes/viz-nastavnik";
import { otvori } from "./viz/otvori";

for (const width of [320, 1440]) {
  test("confirmed teacher review keeps all Studio links at " + width, async ({ page }) => {
    const path = `/nastavnik/rad/${PREDANI_RAD}`;
    await page.setViewportSize({ width, height: 844 });
    await otvori(page, { name: "nastavnik: rad studenta", role: "teacher", path: path + "?prikaz=mentorski" }, "puno");
    const paragraph = page.locator("p[data-node-id]").first();
    await expect(paragraph).toBeVisible();
    const text = await paragraph.innerText();
    await page.getByRole("button", { name: "Studio", exact: true }).click();
    const studio = page.frameLocator('iframe[title="Ductura Studio"]');
    await studio.getByRole("button", { name: "Nastavnik", exact: true }).click();
    await studio.getByRole("button", { name: "Alati aplikacije" }).click();
    const directory = page.getByRole("dialog", { name: "Studio", exact: true });
    await directory.getByText("Pogledi", { exact: true }).click();
    for (const [label, suffix] of Object.entries({
      "Pregled rada": "/pregled", "Izjava": "/pregled?kartica=izjava", "Podrijetlo teksta": "/pregled?kartica=podrijetlo",
      "Potvrda predaje": "/predaja", "Usporedba verzija": "/usporedba",
    })) {
      const link = directory.getByRole("link", { name: label, exact: true });
      await expect(link).toHaveAttribute("href", "/aplikacija" + path + suffix);
      await link.click({ trial: true });
    }
    await directory.getByRole("button", { name: "Na rad", exact: true }).click();
    await expect(directory).toBeHidden();
    await expect(paragraph).toHaveText(text);
  });
}
