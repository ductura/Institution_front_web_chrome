// ED-OGL-26: "Usporedba predaja" as in the ogledni rad: two confirmed submissions, the changed paragraphs in one list and the arrows
// between them, in both themes and at the four widths. Invented work, invented server.
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { axe, setTheme, settle } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const sent = (revision: number, day: string) => ({ kind: "submission", revision, savedMinute: `2026-11-${day}T10:00:00.000Z`, afterDeadline: false });
const LONG = " Rad najprije određuje osnovne pojmove, zatim uspoređuje nalaze istraživanja, a na kraju raspravlja o njihovu značenju.".repeat(4);
const BLOCKS = Array.from({ length: 12 }, (_, i) => [
  { kind: "paragraph", change: "unchanged", text: `Nepromijenjeni odlomak ${i + 1}.` },
  { kind: "paragraph", change: "removed", text: `Čitanje naglas je stara navika ${i + 1}.${LONG}` },
  { kind: "paragraph", change: "added", text: `Čitanje naglas je korisna praksa ${i + 1}.${LONG}` },
]).flat();

async function openCompare(page: Page, versions: unknown[], blocks: unknown[] = BLOCKS) {
  const writes: string[] = [];
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  const server = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.endsWith("/versions")) return route.fulfill({ json: { versions, nextBeforeRevision: null } });
    if (url.pathname.endsWith("/compare")) return route.fulfill({ json: {
      from: Number(url.searchParams.get("from")), to: Number(url.searchParams.get("to")), blocks } });
    if (request.method() !== "GET" && /submission|versions|compare/u.test(url.pathname)) writes.push(url.pathname);
    const result = server.answer("student", request.method(), url.pathname, request.postData());
    return result === "hang" ? undefined : route.fulfill(result);
  });
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await page.evaluate(() => { document.dispatchEvent(new Event("ductura:work-compare", { cancelable: true })); });
  return writes;
}

for (const { width, theme } of [
  { width: 400, theme: "light" }, { width: 1050, theme: "dark" }, { width: 1250, theme: "light" }, { width: 1440, theme: "dark" }, { width: 400, theme: "dark" },
] as const) {
  test(`compares two submissions at ${width}px, ${theme}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    const writes = await openCompare(page, [sent(6, "24"), sent(4, "14"), sent(2, "02")]);
    await setTheme(page, theme);
    const dialog = page.getByRole("dialog", { name: "Usporedba predaja" });
    await expect(dialog.getByLabel("Prije")).toHaveValue("4");
    await expect(dialog.getByLabel("Poslije")).toHaveValue("6");
    const place = dialog.getByRole("status");
    await expect(place).toHaveText("Izmjena 1 od 12");
    // The dialog opens while the theme is being set; its colours are measured once it has stopped fading in.
    await settle(page);
    await axe(page, info, `usporedba-predaja-${width}-${theme}`);

    await dialog.getByRole("button", { name: "Prethodna izmjena" }).click();
    await expect(place).toHaveText("Izmjena 12 od 12");
    const current = dialog.locator("li[aria-current]");
    await expect(current).toContainText("korisna praksa 12");
    await expect(current).toBeInViewport();
    // The row with the arrows stays in sight and does not cover the change.
    await expect(place).toBeInViewport();
    const [bar, change] = [await place.boundingBox(), await current.boundingBox()];
    expect(change!.y).toBeGreaterThanOrEqual(bar!.y + bar!.height);
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);

    await dialog.getByLabel("Prije").selectOption("2");
    await expect(dialog.getByLabel("Poslije").getByRole("option")).toHaveCount(2);
    await expect(place).toHaveText("Izmjena 1 od 12");

    await dialog.getByRole("button", { name: "Dva lista usporedo" }).click();
    const sheets = page.getByRole("dialog", { name: "Usporedba usporedo" });
    await expect(sheets.getByText("Nepromijenjeni odlomak 1.", { exact: true }).first()).toBeVisible();
    await settle(page);
    await axe(page, info, `usporedba-predaja-listovi-${width}-${theme}`);
    await page.keyboard.press("Escape");
    await expect(sheets).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    expect(writes).toEqual([]);
  });
}

// R4-USPOREDBA-PAR: one paragraph deleted, the next two reworded; each is compared with itself, not with its neighbour.
test("a deleted paragraph does not shift the ones after it", async ({ page }) => {
  await page.setViewportSize({ width: 1250, height: 900 });
  const block = (change: string, text: string) => ({ kind: "paragraph", change, text });
  await openCompare(page, [sent(4, "14"), sent(2, "02")], [
    block("removed", "Mreža ima tri razine."), block("removed", "Sudionici su birani iz popisa."), block("removed", "Upitnik je imao deset pitanja."),
    block("added", "Sudionici su birani iz javnog popisa."), block("added", "Upitnik je imao dvanaest pitanja."),
  ]);
  const dialog = page.getByRole("dialog", { name: "Usporedba predaja" });
  await expect(dialog.getByRole("status")).toHaveText("Izmjena 1 od 3");
  await expect(dialog.locator("del")).toHaveText([/Mreža ima tri razine\./u, /deset/u]);
  await expect(dialog.locator("ins")).toHaveText([/javnog/u, /dvanaest/u]);
  await dialog.getByRole("button", { name: "Dva lista usporedo" }).click();
  const cells = page.getByRole("dialog", { name: "Usporedba usporedo" }).locator("[data-side]");
  await expect(cells).toHaveText([/Mreža/u, "", /iz popisa/u, /iz javnog popisa/u, /deset/u, /dvanaest/u]);
});

test("with one submission there is nothing to choose, only the way to the history", async ({ page }) => {
  await openCompare(page, [sent(2, "02")]);
  const dialog = page.getByRole("dialog", { name: "Usporedba", exact: true });
  await expect(dialog.getByText("Za usporedbu su potrebne dvije poslane verzije.")).toBeVisible();
  await expect(dialog.getByRole("combobox")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Povijest rada" }).click();
  await expect(page.getByRole("dialog", { name: "Povijest rada" })).toBeVisible();
});

test("more contrast keeps a field's edge at 3:1 or more in the dark window", async ({ page }) => {
  await openCompare(page, [sent(4, "14"), sent(2, "02")]);
  await setTheme(page, "dark");
  const field = page.getByRole("dialog", { name: "Usporedba predaja" }).getByLabel("Prije");
  await expect(field).toBeVisible();
  const edge = () => field.evaluate((el) => {
    const light = (color: string) => {
      const [r, g, b] = color.match(/[\d.]+/gu)!.slice(0, 3).map((part) => Number(part) / 255)
        .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const { borderTopColor, backgroundColor } = getComputedStyle(el);
    const [low, high] = [light(borderTopColor), light(backgroundColor)].sort((a, b) => a - b);
    return { color: borderTopColor, ratio: (high! + 0.05) / (low! + 0.05) };
  });
  // UREDIVAC-CRNO (Daniel, 26 Dec 2026): on the one black ground a field is seen by its edge alone, so the edge is --field-rule
  // and holds 3:1 without the setting too, against the sample's --line2.
  await expect.poll(async () => (await edge()).color).toBe("rgb(166, 161, 150)");
  expect((await edge()).ratio).toBeGreaterThanOrEqual(3);
  await page.evaluate(() => { document.documentElement.setAttribute("data-display-contrast", "more"); });
  await expect.poll(async () => (await edge()).ratio).toBeGreaterThanOrEqual(3);
});
