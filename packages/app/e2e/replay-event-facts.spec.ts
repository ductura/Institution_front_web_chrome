// R-79: the five questions about a change, by keyboard, the same for the student and the teacher.
import { test, expect } from "./fixtures/test";
import { annotatedReplay, citedReplay, serveReplay } from "./fixtures/replay-annotations";
import { axe, setTheme } from "./a11y/check";

for (const role of ["student", "teacher"] as const) {
  test(role + " reads a change in five questions", async ({ page }, info) => {
    const { path } = await serveReplay(page, role, await annotatedReplay());
    await page.setViewportSize(role === "student" ? { width: 360, height: 800 } : { width: 1440, height: 900 });
    await page.goto(path);
    await page.locator('[data-session-panel] [aria-controls="rp-details"]').click();
    const view = page.locator("[data-explore]");
    const summary = view.getByText("Pet pitanja o ovoj promjeni", { exact: true });
    await summary.focus();
    await page.keyboard.press("Enter");
    const answers = view.locator("dl > div");
    await expect(answers.locator("dt")).toHaveText(["Što", "Kada", "Gdje", "Zašto", "Kako"]);
    await expect(answers.nth(1).locator("dd > p")).toHaveText(["Promjena 1, sesija 1.", "Prvi korak pripada događaju broj 1 u odsječku 1.", "Vrijeme primitka nije dostupno."]);
    await expect(answers.nth(4).locator("dd")).toHaveText(/^\p{Lu}.*[^.]\.$/u);
    await expect(answers.nth(2).locator("dd")).toContainText("u posljednjem provjerenom stanju rada");
    await expect(answers.nth(3).locator("dd")).toHaveText("Iz same promjene ne vidi se razlog.");
    await view.getByText("Izvori po odlomcima u posljednjem provjerenom stanju rada", { exact: true }).click();
    await expect(view.getByText("U pregledanim odlomcima nema navoda izvora.", { exact: false })).toBeVisible();
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      await axe(page, info, `event-facts-${role}-${theme}`);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });

  // R-119: beside a paste stand several ordinary explanations and the questions for a talk; beside typing there is nothing to explain.
  test(role + " reads what a paste leaves open", async ({ page }, info) => {
    const { path } = await serveReplay(page, role, await annotatedReplay());
    await page.setViewportSize(role === "student" ? { width: 360, height: 800 } : { width: 1440, height: 900 });
    await page.goto(path);
    await page.locator('[data-session-panel] [aria-controls="rp-details"]').click();
    const view = page.locator("[data-explore]");
    const open = view.locator("details[data-open-reading]");
    await expect(open).toHaveCount(0);
    await view.getByRole("combobox", { name: "Vrsta promjene" }).selectOption("paste");
    await view.getByRole("group", { name: "Rezultati pretrage" }).getByRole("button").first().press("Enter");
    await open.locator("summary").press("Enter");
    await expect(open).toContainText("Samo lijepljenje ne otkriva tko ga je napisao.");
    await expect(open.getByRole("list")).toHaveCount(2);
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      await axe(page, info, `open-reading-${role}-${theme}`);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
}

test("a source lists the paragraphs that cite it and opens their last change", async ({ page }, info) => {
  const { path } = await serveReplay(page, "student", await citedReplay());
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(path);
  await page.locator('[data-session-panel] [aria-controls="rp-details"]').click();
  const view = page.locator("[data-explore]");
  await view.getByText("Izvori po odlomcima u posljednjem provjerenom stanju rada", { exact: true }).click();
  await view.getByText("Pet pitanja o ovoj promjeni", { exact: true }).click();
  await expect(view.getByText("U pregledanim odlomcima nema navoda izvora.", { exact: false })).toHaveCount(0);
  const paragraphs = view.getByRole("button", { name: /Odlomak \d/ });
  await expect(paragraphs).toHaveCount(2);
  // One source, named without the page of either citation.
  await expect(view.getByText(/Ogledić/).first()).toBeVisible();
  await expect(view.getByText(/Ogledić.*(7|12)\b/)).toHaveCount(0);
  for (const theme of ["dark", "light"] as const) {
    await setTheme(page, theme);
    await axe(page, info, `event-sources-${theme}`);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  await paragraphs.nth(1).focus();
  await page.keyboard.press("Enter");
  // Of the record's 8 steps one only names the new paragraph and is shown with the change before it (`shown-record.ts`).
  await expect(view.locator("dl > div").nth(1).locator("dd > p")).toHaveText(["Promjena 7, sesija 3.", "Prvi korak pripada događaju broj 6 u odsječku 3.", "Vrijeme primitka nije dostupno."]);
  await expect(view.locator("dl > div").nth(5).locator("dd")).toContainText("Ogledić");
});
