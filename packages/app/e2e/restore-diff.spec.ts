// ED-17 (NF2-P15): an earlier version opened in "Povijest rada" shows what restoring it changes before anything is written:
// how many paragraphs come and go, the change itself and one sentence that nothing is removed. Its bar holds the two answers;
// "Vrati ovu verziju" is the confirmation. Without a network it is off. The server is the VIZ "puno" scenario with the version
// reads answered here; nothing is restored in these tests. Every text and identifier is invented.
import { axe, hiddenFocus, setTheme, settle } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { fakeBlock, fakeDocument } from "../src/host/student/time-machine/fake-port";
import { generatedServer } from "./viz/server";

const VERSIONS = [
  { kind: "checkpoint", revision: 2, savedMinute: "2026-11-02T10:00:00.000Z", name: "Prije prerade uvoda" },
  { kind: "checkpoint", revision: 3, savedMinute: "2026-11-03T10:00:00.000Z" },
  { kind: "submission", revision: 4, savedMinute: "2026-11-04T10:00:00.000Z", afterDeadline: false },
];
const PARAGRAPH = "Ogledni odlomak koji se vraća iz ranije verzije.";
const DOCUMENT = fakeDocument([fakeBlock(1, "Uvod", 1), fakeBlock(2, PARAGRAPH)]);

async function openEditor(page: Page) {
  const restores: string[] = [];
  const generated = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (req.method() === "GET" && /\/versions(-v2)?$/u.test(url.pathname)) {
      return route.fulfill({ json: { versions: VERSIONS, nextBeforeRevision: null } });
    }
    const one = /\/versions\/(\d+)$/u.exec(url.pathname);
    if (req.method() === "GET" && one) return route.fulfill({ json: { revision: Number(one[1]), document: DOCUMENT } });
    if (url.pathname.endsWith("/restores")) restores.push(url.pathname);
    const result = generated.answer("student", req.method(), url.pathname);
    if (result === "hang") return undefined;
    return route.fulfill(result);
  });
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  const skip = page.getByRole("button", { name: "Preskoči vodič" });
  await skip.waitFor({ state: "visible", timeout: 5000 }).then(() => skip.click(), () => undefined);
  return { restores };
}

/** The left column's row (a drawer on a phone) opens the window; nothing of the history stands in the column itself. */
async function openHistory(page: Page) {
  const row = page.locator('[data-rail-open="history"]');
  if (!(await row.isVisible())) await page.getByRole("button", { name: "Sadržaj i alati" }).click();
  await expect(row).toHaveText("Povijest rada");
  await expect(page.locator('[data-rail-group="history"], [data-rail-section="history"]')).toHaveCount(0);
  await row.click();
  const dialog = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: "Kopije rada" }) });
  await expect(dialog).toBeVisible();
  return page.getByRole("dialog").filter({ has: page.locator("[data-work-history]") });
}

for (const { width, height } of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  for (const theme of ["dark", "light"] as const) {
    test.describe(`ED-17 Vraćanje iz prozora Povijest rada, ${width} px, ${theme}`, () => {
      test.use({ viewport: { width, height } });

      test("a version opens with its change, one sentence and the two answers, always in view", async ({ page }, info) => {
        const { restores } = await openEditor(page);
        await setTheme(page, theme);
        const dialog = await openHistory(page);
        await dialog.getByRole("button", { name: /^Prije prerade uvoda/ }).click();
        await expect(dialog.getByRole("heading", { level: 2, name: /^Prije prerade uvoda, 0?2\. ?11\. ?2026\./ })).toBeVisible();
        const change = dialog.locator("[data-current-comparison]");
        await expect(change).toContainText(/Dodano \d+ odlom/);
        await expect(change.locator("ins").first()).toBeVisible();
        // The marks and the quiet ink belong to the paper under them: dark marks on black paper, light ones on white.
        const dark = theme === "dark";
        await expect(change.locator("ins").first()).toHaveCSS("background-color", dark ? "rgb(51, 69, 42)" : "rgb(220, 235, 207)");
        const quiet = await change.locator("[data-chapter-number]").first().evaluate((el) => getComputedStyle(el, "::before").color);
        expect(Number(/\d+/u.exec(quiet)![0]) > 150, quiet).toBe(dark);
        await expect(dialog.getByText("ništa se ne briše")).toHaveCount(1);
        await expect(page.getByRole("alertdialog")).toHaveCount(0);
        // The two answers stay in view under a long text, apart, and do not look alike.
        const [no, yes] = await Promise.all(["Odustani", "Vrati ovu verziju"].map((name) => dialog.getByRole("button", { name }).evaluate((el) => {
          const box = el.getBoundingClientRect();
          return { left: box.left, right: box.right, bottom: box.bottom, tone: getComputedStyle(el).backgroundColor };
        })));
        expect(yes!.left - no!.right).toBeGreaterThanOrEqual(6);
        expect(yes!.tone).not.toBe(no!.tone);
        expect(yes!.bottom).toBeLessThanOrEqual(height);
        expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
        await settle(page);
        await axe(page, info, `restore-diff-${width}-${theme}`);
        expect(await hiddenFocus(page)).toEqual([]);
        await dialog.getByRole("button", { name: "Odustani" }).click();
        await expect(dialog.getByRole("heading", { name: "Povijest rada" })).toBeVisible();
        expect(restores).toEqual([]);
      });
    });
  }
}

test.describe("ED-17 Vraćanje bez mreže", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("without a network the restore is off and says why; it comes back with the network", async ({ page }) => {
    await openEditor(page);
    const dialog = await openHistory(page);
    await dialog.getByRole("button", { name: /^Verzija 3/ }).click();
    await page.evaluate(() => {
      Object.defineProperty(navigator, "onLine", { configurable: true, get: () => false });
      window.dispatchEvent(new Event("offline"));
    });
    await expect(dialog.getByText("Vraćanje traži vezu s mrežom.")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Vrati ovu verziju" })).toBeDisabled();
    await page.evaluate(() => {
      Object.defineProperty(navigator, "onLine", { configurable: true, get: () => true });
      window.dispatchEvent(new Event("online"));
    });
    await expect(dialog.getByText("Vraćanje traži vezu s mrežom.")).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: "Vrati ovu verziju" })).toBeEnabled();
  });
});
