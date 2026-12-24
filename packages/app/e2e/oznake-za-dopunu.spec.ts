// ED-STUD-OBAVIJEST-OZNAKE: a place marked [?] or [izvor] puts nothing on the sheet and moves no text; Provjera counts
// the places and leads from one to the next, on a phone too. Invented texts and the shared invented server.
import { axe, setTheme, settle } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;

for (const [width, height, theme] of [[1280, 900, "light"], [390, 844, "dark"]] as const) {
  test(`the marked places are in Provjera and not on the sheet at ${width}px, ${theme}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    const fake = generatedServer("puno");
    await page.route("**/api/v1/**", (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (path === "/api/v1/evidence/commit") return;
      const response = fake.answer("student", request.method(), path, request.postData());
      if (response !== "hang") return route.fulfill(response);
    });
    await page.goto(`/aplikacija${work.path}`);
    const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
    await expect(sheet).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    await setTheme(page, theme);

    await sheet.click();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.insertText("Ogledna rečenica ");
    await settle(page);
    const line = sheet.locator("p").last();
    const before = await line.boundingBox();
    await page.keyboard.insertText("[?] i [izvor].");
    // Longer than the pause after which the places are counted.
    await page.waitForTimeout(600);
    expect((await line.boundingBox())!.y).toBe(before!.y);
    await expect(page.locator("article.sheet").getByText("s oznakom")).toHaveCount(0);

    // The marks go off the screen, so a jump has to bring them back.
    for (let i = 0; i < 40; i++) await page.keyboard.press("Enter");
    await page.keyboard.insertText("Kraj oglednog rada.");
    await sheet.getByText("Kraj oglednog rada.").scrollIntoViewIfNeeded();
    await expect(sheet.getByText("Ogledna rečenica")).not.toBeInViewport();

    const openProvjera = async () => {
      const tab = page.getByRole("tab", { name: /Pregled/ });
      if (!(await tab.isVisible())) await page.getByRole("button", { name: "Mentor", exact: true }).first().click();
      await tab.click();
    };
    await openProvjera();
    const row = page.locator('[data-provjera-row="praznine"]');
    await expect(row).toContainText("2 mjesta čekaju dopunu, idi na sljedeće");
    await row.scrollIntoViewIfNeeded();
    await settle(page);
    await axe(page, info, `oznake-${width}`);
    for (const mark of ["[?]", "[izvor]"]) {
      if (!(await row.isVisible())) await openProvjera();
      await row.click();
      await expect(sheet).toBeFocused();
      expect(await page.evaluate(() => getSelection()!.toString())).toBe(mark);
      // Seen by the student: the middle of the selected mark is on the screen and nothing covers it.
      await expect.poll(() => page.evaluate(() => {
        const { left, top, width, height } = getSelection()!.getRangeAt(0).getBoundingClientRect();
        return document.elementFromPoint(left + width / 2, top + height / 2)?.closest(".ProseMirror") != null;
      }), mark).toBe(true);
    }

    // The other jumps of Provjera take the same step: a row of the draft view leads to its paragraph, now off the screen.
    const end = sheet.getByText("Kraj oglednog rada.");
    await expect(end).not.toBeInViewport();
    if (!(await row.isVisible())) await openProvjera();
    await page.getByRole("button", { name: /^Svi alati pregleda/u }).click();
    const tools = page.getByRole("dialog", { name: "Svi alati pregleda" });
    await tools.getByRole("button", { name: "Cijeli rad", exact: true }).click();
    await tools.getByRole("button", { name: "Nacrt", exact: true }).click();
    await tools.getByRole("button", { name: /Kraj oglednog rada/ }).click();
    await expect(sheet).toBeFocused();
    await expect(end).toBeInViewport();
  });
}

test("a work that is opened with marked places has them counted before anything is typed", async ({ page }) => {
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") return;
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response !== "hang") return route.fulfill(response);
  });
  const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
  await page.goto(`/aplikacija${work.path}`);
  await expect(sheet).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await sheet.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("Ogledna [?] i [izvor].");
  // Longer than the pause after which the text is kept on the device.
  await page.waitForTimeout(1500);

  await page.reload();
  await expect(sheet).toContainText("Ogledna [?] i [izvor].", { timeout: 20_000 });
  await page.getByRole("tab", { name: /Pregled/ }).click();
  await expect(page.locator('[data-provjera-row="praznine"]')).toContainText("2 mjesta čekaju dopunu");
});
