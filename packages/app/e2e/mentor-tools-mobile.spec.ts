import { expect, test } from "./fixtures/test";
import { PREDANI_RAD } from "../test-fakes/viz-nastavnik";
import { DOKUMENT_T1 } from "../test-fakes/viz-predaja";
import { FIKSNI_DATUM } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

test.use({ hasTouch: true });

for (const submitted of [false, true]) test(`mentor keeps an unsent private note across rotation, tools and student preview (${submitted ? "submission" : "draft"})`, async ({ page }) => {
  const server = generatedServer("puno", { potvrdeniRad: submitted });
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
  await page.goto(`/aplikacija/nastavnik/rad/${submitted ? PREDANI_RAD : DOKUMENT_T1}`);
  const review = submitted ? page.getByRole("button", { name: "Alati pregleda", exact: true }) : page.locator('[data-dock="check"]');
  await review.tap();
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
  await page.keyboard.press("Escape");
  if (submitted) await expect(page.locator("[data-review-drawer]")).toHaveCount(0);
  else await expect(menu).toBeHidden();
  const preview = (active: boolean) => page.getByRole("button", {
    name: submitted ? (active ? "Nastavnički prikaz" : "Prikaz studenta") : "Student", exact: true,
  });
  await preview(false).tap();
  await expect(preview(true)).toHaveAttribute("aria-pressed", "true");
  await expect(menu).toHaveCount(0);
  await expect(note).toHaveCount(0);
  expect(await page.evaluate(() => Array.from(document.querySelectorAll("textarea"), field => field.value))).not.toContain(draft);
  await preview(true).tap();
  await expect(preview(false)).toHaveAttribute("aria-pressed", "false");
  await review.tap();
  await openNote();
  await expect(note.getByRole("textbox")).toHaveValue(draft);
  expect(writes).toEqual([]);
});
