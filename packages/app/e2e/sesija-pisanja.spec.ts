// ED-77: "Sesija pisanja" at the foot of the right panel. A session started with a goal counts the words written,
// "Završi" shows the summary by chapter and the earlier sessions. The server is the VIZ "puno" scenario; every
// person and text is invented.
import { startWithEditorPanel } from "./open-editor-panel";
import { expect, test, type Page } from "./fixtures/test";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

async function student(page: Page) {
  const server = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const result = server.answer("student", req.method(), new URL(req.url()).pathname);
    return result === "hang" ? undefined : route.fulfill(result);
  });
}

async function skipGuide(page: Page) {
  const skip = page.getByRole("button", { name: "Preskoči vodič" });
  await skip.waitFor({ state: "visible", timeout: 5000 }).then(() => skip.click(), () => undefined);
}

test("ED-77: a writing session counts the words written and sums them up", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await student(page);
  // A slow first visit can mount the guide after the sheet becomes visible.
  await page.addLocatorHandler(page.getByRole("button", { name: "Preskoči vodič" }), button => button.click());
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);

  const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(sheet).toBeVisible({ timeout: 20_000 });
  // ED-OGL: as in the sample, no session row in the right panel; "Pronađi alat" asks it, the rail's goal shows it.
  await expect(page.locator("[data-writing-session]")).toHaveCount(0);
  const palette = async (name: string) => {
    await sheet.press("Control+k");
    const tools = page.getByRole("dialog", { name: "Svi alati", exact: true });
    await tools.getByRole("combobox").fill(name);
    await tools.getByRole("combobox").press("Enter");
  };

  await palette("Sesija pisanja: započni");
  const start = page.getByRole("dialog", { name: "Sesija pisanja" });
  await expect(start).toContainText("Sesije vidite samo Vi.");
  await start.getByRole("button", { name: "150", exact: true }).click();
  await start.getByRole("button", { name: "25 min", exact: true }).click();
  await start.getByRole("button", { name: "Započni", exact: true }).click();
  const goal = page.locator("[data-rail-foot]");
  await expect(goal).toHaveAttribute("data-foot-kind", "today");
  await expect(goal.locator("[data-foot-words]")).toHaveText("0 od 150 riječi");

  // E09: remount the whole work before writing. A fresh goal must not be
  // silently started in place of the running session.
  const storedSession = () => page.evaluate(() => Object.keys(localStorage)
    .filter(key => key.startsWith("ductura.writing-session:"))
    .map(key => JSON.parse(localStorage.getItem(key)!)));
  const before = await storedSession();
  expect(before).toEqual([expect.objectContaining({ goalWords: 150, goalMinutes: 25 })]);
  await page.clock.setFixedTime(new Date(new Date(FIKSNI_DATUM).getTime() + 120_000));
  await page.reload();
  await expect(sheet).toBeVisible({ timeout: 20_000 });
  await expect(goal.locator("[data-foot-words]")).toHaveText("0 od 150 riječi");
  expect(await storedSession()).toEqual(before);
  await sheet.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("Zamišljena rečenica od pet riječi.");
  await expect(goal.locator("[data-foot-words]")).toHaveText("5 od 150 riječi");

  await palette("Sesija pisanja: završi");
  const done = page.getByRole("dialog", { name: "Sesija je gotova" });
  await expect(done).toContainText("Napisano 5 riječi u 2 min.");
  await expect(done).toContainText("Do cilja je ostalo 145 riječi.");
  await expect(done.getByRole("heading", { name: "Prethodne sesije" })).toBeVisible();
  await expect(done).toContainText("+5 riječi, 2 min");
  await done.getByRole("button", { name: "Zatvori" }).click();
  expect(await storedSession()).toEqual([]);
  await expect(goal.locator("[data-foot-words]")).not.toHaveText(/od 150 riječi$/);
});

test("ED-OGL: the right panel has no foot row of its own, and its last control is not covered", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await student(page);
  await startWithEditorPanel(page);
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  await skipGuide(page);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });

  await expect(page.locator("[data-panel-footer]")).toHaveCount(0);
  const scroller = page.locator("[data-panel-scroll]");
  // The last drawn control in the scrolling area, scrolled into view, is the one hit there.
  const result = await scroller.evaluate((area) => {
    const drawn = [...area.querySelectorAll<HTMLElement>("button, a[href], input, textarea, select, [tabindex='0']")]
      .filter((el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden");
    const last = drawn.at(-1);
    if (!last) return { found: false, covered: false };
    last.scrollIntoView({ block: "end" });
    const r = last.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return { found: true, covered: hit === null || !last.contains(hit) && !hit.contains(last) };
  });
  expect(result.found).toBe(true);
  expect(result.covered).toBe(false);
});
