// ED-POB-17: the last words typed right before the tab is closed or reloaded. The write to the device takes a moment
// after the last letter; until it ends the browser asks before it leaves. Every value is invented.
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const LAST = "Zadnja sintetična rečenica prije zatvaranja.";
const sheet = (page: Page) => page.locator('.ProseMirror[contenteditable="true"]').first();

async function open(page: Page) {
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const response = fake.answer("student", request.method(), new URL(request.url()).pathname, request.postData());
    return response === "hang" ? undefined : route.fulfill(response);
  });
  await page.goto(`/aplikacija${work.path}`);
  await expect(sheet(page)).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await sheet(page).locator("p").first().click();
  await page.keyboard.press("End");
}

/** Whether the browser asks before the reload; `stay` is the author's answer. */
async function reload(page: Page, stay: boolean): Promise<string | null> {
  let asked: string | null = null;
  const answer = (dialog: import("@playwright/test").Dialog) => {
    asked = dialog.type();
    return stay ? dialog.dismiss() : dialog.accept();
  };
  page.on("dialog", answer);
  await page.evaluate(() => { setTimeout(() => location.reload(), 0); });
  if (stay) await expect.poll(() => asked).toBe("beforeunload");
  else await page.waitForEvent("load");
  page.off("dialog", answer);
  return asked;
}

test("a reload right after the last letter asks first; the author who stays keeps every word", async ({ page }) => {
  await open(page);
  await page.keyboard.type(` ${LAST}`);
  expect(await reload(page, true)).toBe("beforeunload");
  await expect(sheet(page)).toContainText(LAST);
  // The question itself started the write; once it ended the page leaves without asking, and the words are back.
  await page.waitForTimeout(1_500);
  expect(await reload(page, false)).toBeNull();
  await expect(sheet(page)).toContainText(LAST, { timeout: 20_000 });
});

// The same however long after the last letter the reload comes: inside the 400 ms debounce the write has not begun.
for (const wait of [0, 50, 200]) {
  test(`a reload ${wait} ms after the last letter asks; the words the author stayed for survive the next reload`, async ({ page }) => {
    await open(page);
    await page.keyboard.type(` ${LAST}`);
    await page.waitForTimeout(wait);
    expect(await reload(page, true)).toBe("beforeunload");
    await page.waitForTimeout(1_500);
    await reload(page, false);
    await expect(sheet(page)).toContainText(LAST, { timeout: 20_000 });
  });
}

test("a sheet nobody typed in never asks", async ({ page }) => {
  await open(page);
  expect(await reload(page, false)).toBeNull();
});
