import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { clickBarTool } from "./fixtures/bar-tool";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

for (const width of [1440, 390]) {
  test(`new chapter in the course editor via Insert, the sheet and the command palette at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const server = generatedServer("puno");
    await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
    await page.route("**/api/v1/**", (route) => {
      const request = route.request();
      const answer = server.answer("student", request.method(), new URL(request.url()).pathname);
      if (answer !== "hang") return route.fulfill(answer);
    });
    await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
    const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
    await expect(editor).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);

    const dialog = page.getByRole("dialog", { name: "Dodaj poglavlje" });
    const add = dialog.getByRole("button", { name: "Dodaj", exact: true });
    const title = dialog.getByRole("textbox", { name: "Naslov" });
    const chapter = "Izmišljena analiza vrtova";
    const subheading = "Izmišljeni uvjeti mjerenja";
    const intro = "Izmišljeni uvodni pregled";
    await clickBarTool(page, "insert", /^Umetni ›/u);
    await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Dodaj poglavlje/u }).click();
    await add.click();
    await expect(dialog.getByText("Upišite naslov.")).toBeVisible();
    await title.fill(chapter);
    await add.click();
    await expect(editor.locator("h2").last()).toHaveText(chapter);
    await expect(editor).toBeFocused();

    await page.locator("[data-chapter-tail]").getByRole("button", { name: "Dodaj poglavlje" }).click();
    await title.fill(subheading);
    await dialog.getByRole("combobox", { name: "Razina" }).selectOption({ label: "Podnaslov" });
    await add.click();
    await expect(editor.locator("h3").last()).toHaveText(subheading);
    await expect(editor).toBeFocused();

    await page.keyboard.press("Control+k");
    await page.getByRole("dialog").getByRole("combobox").fill("Dodaj poglavlje");
    await page.keyboard.press("Enter");
    await title.fill(intro);
    await dialog.getByRole("combobox", { name: "Položaj" }).selectOption({ index: 1 });
    await add.click();
    await expect(editor.locator("h2").first()).toHaveText(intro);
    await expect(editor).toBeFocused();
    await page.keyboard.press("Control+z");
    await expect(editor.getByText(intro, { exact: true })).toHaveCount(0);
    await expect(editor.locator("h2").last()).toHaveText(chapter);
    await expect(editor.locator("h3").last()).toHaveText(subheading);
  });
}
