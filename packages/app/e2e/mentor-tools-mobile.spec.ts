import { expect, test } from "./fixtures/test";
import { DOKUMENT_T1 } from "../test-fakes/viz-predaja";
import { FIKSNI_DATUM } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

test.use({ hasTouch: true });

test("mentor keeps an unsent private note while rotating and browsing tools", async ({ page }) => {
  const server = generatedServer("puno");
  const writes: string[] = [];
  const phone = { width: 320, height: 568 };
  await page.setViewportSize(phone);
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path.endsWith("/teacher-notes")) {
      if (req.method() !== "GET") writes.push(path);
      return route.fulfill({ json: { notes: [] } });
    }
    const result = server.answer("teacher", req.method(), path, req.postData());
    return result === "hang" ? undefined : route.fulfill(result);
  });
  await page.goto(`/aplikacija/nastavnik/rad/${DOKUMENT_T1}`);
  await page.locator('[data-dock="check"]').tap();
  const menu = page.getByRole("button", { name: "Mentorski alati", exact: true });
  const note = page.getByRole("dialog", { name: "Bilješke mentora" });
  const draft = "Privatna skica za konzultacije";
  async function openNote() {
    await menu.tap();
    await page.getByRole("button", { name: "Privatne bilješke" }).tap();
    await expect(note).toBeVisible();
  }
  await openNote();
  await note.getByRole("textbox").fill(draft);
  await page.setViewportSize({ width: 568, height: 320 });
  await expect(note.getByRole("textbox")).toHaveValue(draft);
  expect(await note.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await page.setViewportSize(phone);
  await note.getByRole("button", { name: "Gotovo" }).tap();
  await menu.tap();
  await page.getByRole("button", { name: "Statistika rada", exact: true }).tap();
  const stats = page.getByRole("dialog", { name: "Statistika rada" });
  await expect(stats).toContainText("znakova");
  await expect(stats).not.toContainText(draft);
  await stats.getByRole("button", { name: "Zatvori" }).tap();
  await openNote();
  await expect(note.getByRole("textbox")).toHaveValue(draft);
  expect(writes).toEqual([]);
});
