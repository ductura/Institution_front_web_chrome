// A slow server and one special edit ("Popravi" with its saved point): the sheet is given back when the window is closed
// before the answer, and while it is held after the change the page says why. Every person and text is invented.
import { T1 } from "../test-fakes/viz-scenariji";
import { skipGuide } from "./fixtures/guide";
import { signedCommits } from "./fixtures/signed-commits";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

type Slow = { commit: number; point: number };
const after = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const sheet = (page: Page) => page.locator(".ProseMirror").first();
const held = (page: Page) => page.getByRole("region", { name: "Čekanje poslužitelja" }).getByRole("status");

/** The work open with one slip typed and confirmed, and "Provjere" open on it. */
async function slip(page: Page, slow: Slow) {
  const server = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const result = server.answer("student", request.method(), new URL(request.url()).pathname);
    return result === "hang" ? undefined : route.fulfill(result);
  });
  const opened = server.answer("student", "POST", "/api/v1/evidence/open");
  if (opened === "hang" || !opened.body) throw new Error("Missing work in puno");
  const work = JSON.parse(String(opened.body)) as { currentRevision: number };
  const first = work.currentRevision;
  let revision = first;
  await signedCommits(page, work, (saved) => { revision = saved; });
  await page.route("**/api/v1/evidence/commit{,/paste}", async (route) => { await after(slow.commit); return route.fallback(); });
  await page.route("**/api/v1/works/*/checkpoints", async (route) => {
    await after(slow.point);
    return route.fulfill({ json: { outcome: "saved", revision } });
  });
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  await skipGuide(page);
  await page.addLocatorHandler(page.getByRole("button", { name: "Preskoči vodič" }), (button) => button.click());
  await expect(sheet(page)).toHaveAttribute("contenteditable", "true", { timeout: 20_000 });
  await sheet(page).click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("Probni odlomak , za provjeru.");
  await expect.poll(() => revision, { timeout: 15_000 }).toBeGreaterThan(first);
  const tab = page.getByRole("tab", { name: /Pregled/ });
  if (!(await tab.isVisible())) await page.getByRole("button", { name: "Mentor", exact: true }).first().click();
  await tab.click();
  await page.getByRole("button", { name: /^Svi alati pregleda/u }).click();
  await page.getByRole("button", { name: "Provjere", exact: true }).click();
  return page.getByRole("region", { name: "Sitnice" }).getByRole("list", { name: "Sitnice u tekstu" })
    .getByRole("listitem").filter({ hasText: "Probni" }).getByRole("button", { name: "Popravi" });
}

/** By keyboard: the window, and on a phone the sheet of panels under it. */
async function closeWindow(page: Page) {
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-pregled-window]")).toHaveCount(0);
  if ((page.viewportSize()?.width ?? 0) < 700) await page.keyboard.press("Escape");
}

async function typeAtEnd(page: Page, text: string) {
  await sheet(page).locator(":scope > p").last().click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(text);
}

for (const width of [1440, 390]) {
  test(`a closed window gives the sheet back before the slow point answers (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const fix = await slip(page, { commit: 0, point: 6_000 });
    const point = (url: string) => url.includes("/checkpoints");
    let late = false;
    const asked = page.waitForRequest((request) => point(request.url()) && request.method() === "POST");
    const answered = page.waitForResponse((response) => point(response.url()) && response.request().method() === "POST")
      .then(() => { late = true; });
    await fix.click();
    await asked;
    await expect(sheet(page)).toHaveAttribute("contenteditable", "false");
    await closeWindow(page);
    await expect(sheet(page)).toHaveAttribute("contenteditable", "true", { timeout: 2_000 });
    expect(late, "the sheet came back before the answer").toBe(false);
    await typeAtEnd(page, " Pišem dalje.");
    await answered;
    await after(500);
    await expect(sheet(page)).toContainText("Probni odlomak , za provjeru. Pišem dalje.");
  });

  test(`while the sheet is held the page says why, and nothing typed before or after is lost (${width})`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height: 844 });
    const slow = { commit: 0, point: 0 };
    const fix = await slip(page, slow);
    slow.commit = 30_000;
    await fix.click();
    const start = Date.now();
    await expect(sheet(page)).toContainText("Probni odlomak, za provjeru.");
    await closeWindow(page);
    await expect(held(page)).toContainText("Pisanje je zaključano najviše 20 sekundi.");
    await expect(sheet(page)).toHaveAttribute("contenteditable", "false");
    if (width === 390) {
      // The notice stands over the phone's bottom row and leaves it free.
      const notice = await held(page).boundingBox();
      const row = await page.getByRole("button", { name: "Sadržaj", exact: true }).last().boundingBox();
      if (!notice || !row) throw new Error("Missing notice or bottom row");
      expect(notice.y + notice.height).toBeLessThanOrEqual(row.y);
    }
    await expect(sheet(page)).toHaveAttribute("contenteditable", "true", { timeout: 25_000 });
    expect(Date.now() - start).toBeLessThan(23_000);
    await expect(held(page)).toBeEmpty();
    await typeAtEnd(page, " Pišem dalje.");
    await expect(sheet(page)).toContainText("Probni odlomak, za provjeru. Pišem dalje.");
    await after(1_000);
    await page.reload();
    await expect(sheet(page)).toContainText("Probni odlomak, za provjeru. Pišem dalje.", { timeout: 20_000 });
  });
}
