// ED-T1: the student editor's toolbar customising and its narrow-screen behaviour (a work in the new document form, v4).
// "Više, Prilagodi alatnu traku" moves a tool between the bar and Više and changes the look of the buttons; the choice is kept
// in this browser and survives a reload. "Više, Prikaz i čitanje" sets the personal reading preferences, also kept. On a
// narrow screen the bar stays one usable row: no horizontal page scroll, and a tool that lives in Više still works.
// Text size ("Prikaz, Veći tekst") is covered by quick-tools.spec.ts. Every value is invented; evidence/open is answered
// with the shared v4 fixture as in editor-table-bar.spec.ts.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";
import { allTools, clickBarTool, pressTool } from "./fixtures/bar-tool";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const manuscript = structuredClone(FIXTURE_V4);
for (const node of manuscript.nodes) {
  if (node.type === "heading") node.level = 2;
  if (node.type === "image") {
    delete node.attachmentId;
    delete node.attachmentSha256;
    delete node.crop;
  }
}
const jcs = canonicalizeJcs(manuscript);

async function openWork(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 });
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") return;
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    return route.fulfill({ json: {
      ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
      documentHash: createHash("sha256").update(jcs).digest("hex"),
      document: Buffer.from(jcs).toString("base64"),
    } });
  });
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return editor;
}

const row = (page: Page) => page.locator("[data-student-tools]");
// The bar's own Više (a phone also shows "Brzi alati" with a Više of its own); it is drawn only while a tool lives in it.
const moreButton = (page: Page) => row(page).locator('[data-toolbar-action="more"]');
// "⋯" opens the "Svi alati" palette; what the bar folds is listed there as options, in the sample's groups.
const moreMenu = (page: Page) => allTools(page).dialog;
const moreOption = (page: Page, name: RegExp) => allTools(page).list.getByRole("option", { name }).first();
const horizontalOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** "Prikaz" holds the customise dialog and the reading preferences at every width a computer has. */
async function openMenuItem(page: Page, name: RegExp) {
  await clickBarTool(page, "view", /^Prikaz ›/u);
  await page.getByRole("menuitem", { name }).click();
}

test.describe("customising the toolbar", () => {
  test("a tool moved to Više leaves the bar, stays in Više, and is kept after a reload", async ({ page }) => {
    await openWork(page, 1440);
    const italic = row(page).getByRole("button", { name: "Kurziv", exact: true });
    await expect(italic).toBeVisible();

    await openMenuItem(page, /^Prilagodi (?:alatnu traku|alate)\b/u);
    const dialog = page.getByRole("dialog", { name: "Prilagodi alate" });
    const italicRow = dialog.getByRole("listitem").filter({ has: page.getByText("Kurziv", { exact: true }) });
    const onBar = italicRow.getByRole("checkbox", { name: "Kurziv", exact: true });
    await expect(onBar).toBeChecked();
    await onBar.click();
    await expect(onBar).not.toBeChecked();
    await dialog.getByRole("button", { name: "Gotovo" }).click();
    await expect(dialog).toHaveCount(0);

    await expect(italic).toHaveCount(0);
    await moreButton(page).click();
    await expect(moreOption(page, /^Kurziv\b/u)).toBeVisible();
    await page.keyboard.press("Escape");

    await page.reload();
    await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    await expect(row(page).getByRole("button", { name: "Podebljano", exact: true })).toBeVisible();
    await expect(italic).toHaveCount(0);

    // "Vrati zadano" puts the tool back on the bar.
    await openMenuItem(page, /^Prilagodi (?:alatnu traku|alate)\b/u);
    await dialog.getByRole("button", { name: "Vrati zadano" }).click();
    await dialog.getByRole("button", { name: "Gotovo" }).click();
    await expect(italic).toBeVisible();
  });

  test("the look of the buttons changes the bar at once and is kept after a reload", async ({ page }) => {
    await openWork(page, 1440);
    const wrap = row(page).locator("[data-look]").first();
    await expect(wrap).toHaveAttribute("data-look", "both");

    await openMenuItem(page, /^Prilagodi (?:alatnu traku|alate)\b/u);
    const dialog = page.getByRole("dialog", { name: "Prilagodi alate" });
    const look = dialog.getByRole("combobox", { name: "Izgled gumba" });
    await look.selectOption({ label: "Riječi" });
    await expect(look).toHaveValue("words");
    await expect(wrap).toHaveAttribute("data-look", "words");
    await dialog.getByRole("button", { name: "Gotovo" }).click();

    await page.reload();
    await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    await expect(row(page).locator("[data-look]").first()).toHaveAttribute("data-look", "words");
  });
});

test("Prikaz i čitanje sets the reading preferences on the page and keeps them after a reload", async ({ page }) => {
  await openWork(page, 1440);
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-reading-line-height", "standard");

  await openMenuItem(page, /^Prikaz i čitanje\b/u);
  const dialog = page.getByRole("dialog", { name: "Prikaz i čitanje" });
  await dialog.getByRole("combobox", { name: "Prored na zaslonu" }).selectOption({ label: "1,9" });
  const before = dialog.getByRole("combobox", { name: "Prije odlomka" });
  const after = dialog.getByRole("combobox", { name: "Poslije odlomka" });
  await before.selectOption({ label: "6 pt" });
  await after.selectOption({ label: "12 pt" });
  const hint = "Ako imate disleksiju, provjerite čitate li lakše uz veći razmak slova i riječi.";
  await expect(dialog.getByText(hint, { exact: true })).toBeVisible();
  await expect(dialog.getByRole("combobox", { name: "Razmak slova i riječi" })).toHaveAccessibleDescription(hint);
  await dialog.getByRole("combobox", { name: "Pismo za čitanje" }).selectOption({ label: "Za disleksiju" });
  await expect(html).toHaveAttribute("data-reading-line-height", "relaxed");
  await expect(html).toHaveAttribute("data-reading-font", "dyslexia");
  await dialog.getByRole("button", { name: "Gotovo" }).click();

  await page.reload();
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await expect(html).toHaveAttribute("data-reading-line-height", "relaxed");
  await expect(html).toHaveAttribute("data-reading-font", "dyslexia");

  await openMenuItem(page, /^Prikaz i čitanje\b/u);
  await expect(before).toHaveValue("6");
  await expect(after).toHaveValue("12");
  await dialog.getByRole("button", { name: "Vrati na zadano" }).click();
  await expect(before).toHaveValue("standard");
  await expect(after).toHaveValue("standard");
  await expect(html).toHaveAttribute("data-reading-line-height", "standard");
  await expect(html).toHaveAttribute("data-reading-font", "standard");
});

for (const width of [400, 768]) {
  test.describe(`narrow bar at ${width} px`, () => {
    test("the page does not scroll sideways and Više is reachable", async ({ page }) => {
      await openWork(page, width);
      await expect(moreButton(page)).toBeVisible();
      await expect.poll(() => horizontalOverflow(page)).toBeLessThanOrEqual(0);
      expect(await row(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      await moreButton(page).click();
      const menu = moreMenu(page);
      await expect(menu).toBeVisible();
      await expect(moreOption(page, /^Prilagodi (?:alatnu traku|alate)\b/u)).toBeVisible();
      await expect(moreOption(page, /^Postavke čitanja\b|^Prikaz i čitanje\b/u)).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(menu).toBeHidden();
      await expect(moreButton(page)).toBeFocused();
      await expect.poll(() => horizontalOverflow(page)).toBeLessThanOrEqual(0);
    });

    test("Podebljano from Više makes the selected text bold", async ({ page }) => {
      // Bold is put in Više by the person's own arrangement, so it is there at every width.
      await page.addInitScript(() => localStorage.setItem("ductura.toolbar.prefs.v1", JSON.stringify({ order: [], off: ["bold"], look: "icons" })));
      const editor = await openWork(page, width);
      await expect(row(page).getByRole("button", { name: "Podebljano", exact: true })).toHaveCount(0);

      const first = editor.locator("p").first();
      // A triple click selects the whole paragraph, also where a narrow screen wraps it over several lines.
      await first.click({ clickCount: 3 });
      // Every letter of the selected paragraph that is text ends up inside bold.
      const allBold = () => first.evaluate((p) => {
        const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
        let seen = false;
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          // A formula is one piece of its own: bold does not reach into its drawing.
          if (!node.textContent?.trim() || node.parentElement?.closest('[contenteditable="false"]')) continue;
          seen = true;
          if (!node.parentElement?.closest("strong, b")) return false;
        }
        return seen;
      });
      expect(await allBold()).toBe(false);

      await moreButton(page).click();
      await pressTool(page, moreOption(page, /^Podebljano\b/u));
      await expect.poll(allBold).toBe(true);
      await expect.poll(() => horizontalOverflow(page)).toBeLessThanOrEqual(0);
    });
  });
}
