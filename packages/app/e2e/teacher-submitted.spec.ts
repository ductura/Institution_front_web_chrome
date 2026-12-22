import AxeBuilder from "@axe-core/playwright";

import { setTheme, WCAG_TAGS } from "./a11y/check";
import { expect, test } from "./fixtures/test";
import { EARLIER, id, PASSAGE, submittedPath, teacherSubmitted } from "./fixtures/teacher-submitted";

test("a teacher reads a new submitted work, notes a passage and concludes the review", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const saved = await teacherSubmitted(page);
  await page.goto(submittedPath);
  const work = page.getByRole("region", { name: "Predani rad", exact: true });
  await expect(work.getByText(PASSAGE)).toBeVisible();
  await expect(work.getByRole("heading", { name: "Gradski vrtovi u kvartu" })).toBeVisible();
  // The reader takes the whole window, as the frame of a work in progress does.
  expect(await page.locator("[data-predani-rad]").evaluate((el) => [el.getBoundingClientRect().left, el.getBoundingClientRect().width - document.documentElement.clientWidth])).toEqual([0, 0]);

  // Everything the student wrote is there, drawn by our engine: a subheading, both lists, a quote and a table.
  await expect(work.getByRole("heading", { name: "Dogovor o radu" })).toBeAttached();
  await expect(work.locator('[data-marker="2."]')).toHaveText("Zajednički alat");
  await expect(work.locator('[data-marker="•"]')).toHaveText("Sastanak jednom mjesečno");
  await expect(work.locator("[data-quote]")).toHaveText("Vrt je onoliko živ koliko su živi dogovori oko njega.");
  await expect(work.locator("table")).toContainText("Sjever");

  // A reading mark is kept and taken back when it is refused.
  await work.getByRole("button", { name: "Označi kao pročitano" }).first().click();
  await expect.poll(() => saved.read).toEqual([id(1)]);

  // A note on a paragraph, then the letter the student gets.
  await work.locator(`[data-act="at:${id(13)}"]`).click();
  await page.getByRole("button", { name: "Osvrt uz tekst" }).click();
  await page.locator("#entry").fill("Lijepo zaokruženo.");
  await page.getByRole("button", { name: "Spremi bilješku" }).click();
  await expect(work.locator("mark.fr-hit")).toHaveText("Vrt opstaje kada posao nije ovisan o jednoj osobi.");
  expect(saved.notes).toMatchObject([{ kind: "sugg", state: "draft", anchor: { nodeId: id(13) } }]);

  await page.locator('[data-act="review"]:visible').first().click();
  await page.locator("#reflection").fill("Rad jasno pokazuje što drži vrt na okupu.");
  await page.getByRole("button", { name: "Pregledaj kao student" }).click();
  await page.getByRole("button", { name: "Zaključi pregled" }).click();
  await expect(page.getByRole("dialog", { name: "Pregled zaključen" })).toBeVisible();
  expect(saved.letter.published).toMatchObject({ text: "Rad jasno pokazuje što drži vrt na okupu." });
  expect(saved.notes).toMatchObject([{ state: "confirmed" }]);

  // An earlier submission is read only when it is compared.
  await page.getByRole("dialog").getByRole("button", { name: "Gotovo" }).click();
  expect(saved.versionsRead).toEqual([]);
  await page.locator('[data-act="compare"]:visible, [data-act="view:compare"]:visible').first().click();
  await expect(work.locator("ins").first()).toBeVisible();
  expect(saved.versionsRead).toEqual([EARLIER]);
  expect(errors).toEqual([]);
});

test("the submitted work has no accessibility findings in either theme", async ({ page }) => {
  await teacherSubmitted(page);
  await page.goto(submittedPath);
  await expect(page.getByRole("region", { name: "Predani rad", exact: true }).locator("table")).toBeAttached();
  for (const theme of ["dark", "light"] as const) {
    await setTheme(page, theme);
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(violations.map((item) => [item.id, item.nodes.map((node) => node.target)]), theme).toEqual([]);
  }
});

test("without the address of the reader the page stays as it was", async ({ page }) => {
  await teacherSubmitted(page);
  await page.goto(submittedPath.replace("?prikaz=predano", ""));
  await expect(page.locator("[data-predani-rad]")).toHaveCount(0);
  await expect(page.getByText(PASSAGE).first()).toBeVisible();
});
