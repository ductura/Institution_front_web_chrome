import { expect, test, type Page } from "@playwright/test";

// ED-KRUG-01: what only a real browser can tell of the dot and the ring: the native selection and focus, the press
// on a dot that hides under the pointer, a finger that goes on from it, and stillness when less motion is asked for.
const dot = (page: Page) => page.getByRole("button", { name: "Otvori krug" });
const menu = (page: Page, name = "Alati za pisanje") => page.getByRole("menu", { name });
const first = (page: Page) => page.locator("#ToolRing [data-sentence='0']").first();

async function clickText(page: Page) {
  await page.goto("/?only=ToolRing");
  const box = (await first(page).boundingBox())!;
  const at = { x: box.x + 60, y: box.y + 10 };
  await page.mouse.click(at.x, at.y);
  return at;
}
const centre = async (page: Page, name?: string) => {
  // The ring grows out of the dot; its box is its own only when it is open.
  await menu(page, name).evaluate((el) => Promise.allSettled(el.parentElement!.getAnimations({ subtree: true }).map((a) => a.finished)));
  const box = (await menu(page, name).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, r: box.width / 2 };
};

test("the dot comes beside the pointer, stays by its text, and a press on it opens the ring", async ({ page }) => {
  const at = await clickText(page);
  const box = (await dot(page).boundingBox())!;
  expect(box.x + box.width / 2).toBeCloseTo(at.x + 16, 0);
  expect(box.y + box.height / 2).toBeCloseTo(at.y + 22, 0);
  // One wave, then stillness, also while the mouse rests where it clicked.
  await expect.poll(() => dot(page).evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
  await expect(dot(page).locator("svg")).toHaveCSS("transform", "none");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(menu(page)).toBeVisible();
  await expect(dot(page)).toBeHidden();
  const { x, y, r } = await centre(page);
  await page.mouse.move(x, y - r * 0.7);
  await expect(first(page)).toHaveCSS("font-weight", "700");
  await page.mouse.move(x, y);
  await expect(first(page)).toHaveCSS("font-weight", "400");
  await page.mouse.click(x, y - r * 0.7);
  await expect(menu(page)).toBeHidden();
  await expect(first(page)).toHaveCSS("font-weight", "700");
});

test("the text keeps its selection and focus while the ring is used with the mouse", async ({ page }) => {
  await clickText(page);
  await first(page).evaluate((el) => getSelection()!.selectAllChildren(el));
  const box = (await dot(page).boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const { x, y, r } = await centre(page);
  await page.mouse.click(x, y + r * 0.7);
  await expect(menu(page, "Istakni")).toBeVisible();
  expect(await page.evaluate(() => [getSelection()!.toString().slice(0, 5), document.activeElement?.tagName])).toEqual(["Kućno", "BODY"]);
});

test("the ring stays in the window of a phone and takes a finger that goes on from the dot", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await clickText(page);
  const box = (await dot(page).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const cdp = await context.newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", up = 0) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: y - up }] });
  await touch("touchStart");
  await expect(menu(page)).toBeVisible();
  for (const up of [10, 30, 60]) await touch("touchMove", up);
  const ring = await centre(page);
  expect(ring.x - 168).toBeGreaterThanOrEqual(0);
  expect(ring.x + 168).toBeLessThanOrEqual(390);
  await touch("touchEnd");
  await expect(menu(page)).toBeHidden();
  await expect(first(page)).toHaveCSS("font-weight", "700");
  await context.close();
});

test("nothing moves when less motion is asked for", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await clickText(page);
  await dot(page).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitemcheckbox", { name: "Podebljano" })).toBeFocused();
  expect(await page.evaluate(() => document.querySelector("[role=menu]")!.parentElement!.getAnimations({ subtree: true }).length)).toBe(0);
});
