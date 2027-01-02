// ED-POB-09, ED-POB-10: what stays on the device. The browser is asked to keep its storage once there is own text, and a
// work opened after the browser was closed stands where the author last wrote. Every value is invented.
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { openAccountMenu } from "./rail-izbornik";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const sheet = (page: Page) => page.locator('.ProseMirror[contenteditable="true"]').first();

async function serve(page: Page, scope?: string, signedIn = () => true) {
  const fake = generatedServer("puno");
  await page.addInitScript(() => {
    const asked: number[] = [];
    Object.assign(window, { __asked: asked });
    navigator.storage.persisted = async () => false;
    navigator.storage.persist = async () => { asked.push(1); return true; };
  });
  await page.route("**/api/v1/**", (route) => {
    if (!signedIn()) return route.fulfill({ status: 401, json: { code: "unauthenticated" } });
    const request = route.request();
    const response = fake.answer("student", request.method(), new URL(request.url()).pathname, request.postData());
    if (response === "hang") return undefined;
    if (scope && new URL(request.url()).pathname === "/api/v1/me") {
      return route.fulfill({ json: { ...JSON.parse(String(response.body)), journalScope: scope, sessionTag: scope } });
    }
    return route.fulfill(response);
  });
}

async function open(page: Page, scope?: string, signedIn?: () => boolean) {
  await serve(page, scope, signedIn);
  await page.goto(`/aplikacija${work.path}`);
  await expect(sheet(page)).toBeVisible({ timeout: 20_000 });
}

const asked = (page: Page) => page.evaluate(() => (window as unknown as { __asked: number[] }).__asked.length);

for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`a work opened in a new tab stands at the last written place (${size.width})`, async ({ page, context }) => {
    await page.setViewportSize(size);
    await open(page);
    await skipGuide(page);
    expect(await asked(page)).toBe(0);
    // Past the first screen and not the end of the work, where the cursor stands when a work is read from the device.
    const lines = sheet(page).locator("p[data-node-id]");
    await lines.nth(await lines.count() - 2).click();
    await page.keyboard.press("End");
    await page.keyboard.type(" Ovdje je autor stao.");
    await expect.poll(() => asked(page)).toBe(1);
    await page.keyboard.type(" Još malo.");
    await page.waitForTimeout(1_500);
    expect(await asked(page)).toBe(1);
    // The tab, and everything only it knew, is gone.
    await page.close({ runBeforeUnload: false });

    const again = await context.newPage();
    await again.setViewportSize(size);
    await open(again);
    const place = sheet(again).locator("p", { hasText: "Ovdje je autor stao. Još malo." });
    await expect(place).toBeInViewport({ timeout: 20_000 });
    // The keyboard of a phone is not raised by itself.
    expect(await sheet(again).evaluate((el) => el === document.activeElement)).toBe(false);
  });
}

test("the place in the text belongs to the person: a sign-out in one tab empties the other", async ({ page, context }) => {
  const [first, second] = ["a".repeat(64), "b".repeat(64)];
  const places = (at: Page) => at.evaluate(() => ({
    device: Object.keys(localStorage).filter((key) => key.startsWith("ductura.editor.edit-place.")),
    tab: Object.keys(sessionStorage).filter((key) => key.startsWith("ductura.editor.edit-place.")),
  }));
  let signedIn = true;
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, first, () => signedIn);
  await skipGuide(page);
  await sheet(page).locator("p[data-node-id]").first().click();
  await page.keyboard.type(" Ovdje je autor stao.");
  // The place itself; ED-POB-10.b keeps a second key beside it, which the sign-out below has to empty too.
  await expect.poll(async () => (await places(page)).device.filter((key) => !key.endsWith(".server")).length).toBe(1);

  const other = await context.newPage();
  await serve(other, first, () => signedIn);
  await other.route("**/api/v1/auth/logout", (route) => {
    signedIn = false;
    return route.request().isNavigationRequest()
      ? route.fulfill({ contentType: "text/html", body: "Odjavljeni ste" }) : route.fulfill({ status: 303, headers: { location: "/" } });
  });
  await other.goto("/aplikacija/student/moji-zadaci");
  await openAccountMenu(other);
  await other.getByRole("button", { name: "Odjava", exact: true }).click();
  await other.getByRole("dialog", { name: "Odjava", exact: true }).getByRole("button", { name: "Odjavi se", exact: true }).click();
  await expect(other.getByText("Odjavljeni ste", { exact: true })).toBeVisible({ timeout: 15_000 });
  // The tab with the work leaves for the sign-in on its own, at a moment of its choosing.
  await expect(async () => expect(await places(page)).toEqual({ device: [], tab: [] })).toPass({ timeout: 10_000 });
  await page.close({ runBeforeUnload: false });

  const next = await context.newPage();
  await open(next, second);
  expect(await places(next)).toEqual({ device: [], tab: [] });
});

// IDE-S9: another device wrote later. Without a place of its own a device opens there; with one it only offers the way.
type Elsewhere = { place: { block: string; offset: number }; savedAt: string };
const serveOther = (at: Page, elsewhere: () => Elsewhere | null) => at.route("**/editing-place", (route) => {
  const answer = elsewhere();
  return route.request().method() === "GET" && answer ? route.fulfill({ json: answer }) : route.fallback();
});
const caretBlock = (at: Page) => at.evaluate(() => {
  const view = (document.querySelector(".ProseMirror") as unknown as { editor?: { state: { selection: { $head: { parent: { attrs: { nodeId: string } } } } } } }).editor;
  return view?.state.selection.$head.parent.attrs.nodeId;
});

for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test(`"Nastavi ovdje" goes to the place of the other device, and nothing moves before the press (${size.width})`, async ({ page, context }) => {
    let elsewhere: Elsewhere | null = null;
    await page.setViewportSize(size);
    await serve(page);
    await serveOther(page, () => elsewhere);
    await page.goto(`/aplikacija${work.path}`);
    await expect(sheet(page)).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    const lines = sheet(page).locator("p[data-node-id]");
    // The other device wrote in the first paragraph, this one in the last: a work read from the device opens at its end.
    const block = (await lines.first().getAttribute("data-node-id"))!;
    expect(await lines.last().getAttribute("data-node-id")).not.toBe(block);
    await lines.last().click();
    const sent = page.waitForResponse((r) => r.url().endsWith("/editing-place") && r.request().method() === "PUT");
    await page.keyboard.type("Pisano ovdje. ");
    await sent;
    await page.waitForTimeout(1_500);
    await page.close({ runBeforeUnload: false });

    elsewhere = { place: { block, offset: 3 }, savedAt: new Date(Date.now() + 60_000).toISOString() };
    const again = await context.newPage();
    await again.setViewportSize(size);
    await serve(again);
    await serveOther(again, () => elsewhere);
    await again.goto(`/aplikacija${work.path}`);
    const offer = again.locator("[data-elsewhere]");
    await expect(offer).toBeVisible({ timeout: 20_000 });
    await expect(sheet(again)).toContainText("Pisano ovdje.");
    expect(await caretBlock(again)).not.toBe(block);
    if (process.env.ELSEWHERE_SHOTS) await again.screenshot({ path: `${process.env.ELSEWHERE_SHOTS}/nastavi-ovdje-${size.width}.png` });
    await offer.getByRole("button", { name: "Nastavi ovdje", exact: true }).click();
    await expect(offer).toBeHidden();
    await expect(sheet(again).locator(`p[data-node-id="${block}"]`)).toBeInViewport();
    expect(await caretBlock(again)).toBe(block);
    await expect(sheet(again)).toContainText("Pisano ovdje.");
    await again.close({ runBeforeUnload: false });
  });

  test(`a device that never had the work opens at the place of the other device by itself (${size.width})`, async ({ page }) => {
    let block = "";
    await page.setViewportSize(size);
    await serve(page);
    // The last place is the first paragraph: a work without a place opens at its end.
    await page.route("**/editing-place", async (route) => {
      if (route.request().method() !== "GET") return route.fallback();
      block = (await sheet(page).locator("p[data-node-id]").first().getAttribute("data-node-id"))!;
      return route.fulfill({ json: { place: { block, offset: 3 }, savedAt: new Date().toISOString() } satisfies Elsewhere });
    });
    await page.goto(`/aplikacija${work.path}`);
    await expect(sheet(page)).toBeVisible({ timeout: 20_000 });
    await expect.poll(async () => block !== "" && await caretBlock(page) === block, { timeout: 20_000 }).toBe(true);
    await expect(page.locator("[data-elsewhere]")).toBeHidden();
  });
}
