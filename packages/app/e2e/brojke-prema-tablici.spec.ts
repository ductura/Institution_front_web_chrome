// ED-POB-168 (EF-157): Pregled, Brojke bez izvora: a sentence that mentions a table and has a number the table does not
// have leads to that number. A total and a rounded share are the same number. Every value is invented.
import { axe, settle } from "./a11y/check";
import { openWork } from "./fixtures/open-work";
import { expect, test } from "./fixtures/test";

const TABLE = { title: "Odgovori po naselju", rows: [["Naselje", "Odgovori", "Udio (%)"], ["Prvo", "125", "62,5"], ["Drugo", "75", "37,5"]] };
const TEXT = [
  "U tablici 1 zbrojeno je 200 odgovora iz oba naselja. Prvo naselje ima 65,2 % odgovora, kako pokazuje tablica 1.",
  "Tablica 1 pokazuje i da drugo naselje daje 38 % svih odgovora.",
];

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`EF-157: a number that is not in the mentioned table leads to its place at ${width}px`, async ({ page }, info) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height });
    await openWork(page, TEXT, TABLE);
    const tab = page.getByRole("tab", { name: /Pregled/ });
    const openNumbers = async () => {
      if (!(await tab.isVisible())) await page.getByRole("button", { name: "Mentor", exact: true }).first().click();
      await tab.click();
      await page.getByRole("button", { name: /^Svi alati pregleda/u }).click();
      await page.getByRole("button", { name: "Brojke bez izvora", exact: true }).click();
    };
    await openNumbers();
    const list = page.getByRole("region", { name: "Brojke kojih nema u tablici (1)" });
    await expect(list.getByRole("button")).toHaveText(["65,2 % Prvo naselje ima 65,2 % odgovora, kako pokazuje tablica 1."]);
    await settle(page);
    await axe(page, info, `brojke-prema-tablici-${width}`);

    await list.getByRole("button").click();
    await expect(page.getByRole("dialog", { name: "Svi alati pregleda" })).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe("65,2 %");
    await page.keyboard.insertText("62,5 %");
    await openNumbers();
    await expect(page.getByRole("heading", { name: "Brojke kojih nema u tablici (0)" })).toBeVisible();
  });
}
