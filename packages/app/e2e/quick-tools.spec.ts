// ED-31 (P2-1b): the context button follows the cursor, Prikaz sets the text size on the screen, and a phone
// keeps the bottom dock while writing (the old "Brzi alati" bar is gone). Invented assignment, invented server.
import { expect, test, type Page } from "./fixtures/test";
import { skipGuide } from "./fixtures/guide";
import { clickBarTool } from "./fixtures/bar-tool";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c31";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d31";
const SCOPE = "d".repeat(64);
const TAG = "izmisljena-oznaka-prijave-0031";
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

async function server(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: { role: "student", institution: { displayName: "Izmišljeni fakultet" }, journalScope: SCOPE, sessionTag: TAG },
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Izmišljeni kolegij", assignments: [
      { id: ID, title: "Izmišljeni seminar o gradskim vrtovima", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
}

async function openEditor(page: Page) {
  await server(page);
  await page.goto(PATH);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await editor.focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  return editor;
}

test.describe("ED-31 on a wide screen", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test("the context button turns a chapter into a subchapter", async ({ page }) => {
    const editor = await openEditor(page);
    const button = page.getByRole("button", { name: "Naslov ▾" });
    await expect(button).toHaveCount(0);
    await page.keyboard.type("Izmišljeno poglavlje");
    await page.keyboard.press("Control+Alt+2");
    await expect(editor.locator("h2", { hasText: "Izmišljeno poglavlje" })).toBeVisible();
    await button.click();
    await expect(page.getByRole("menuitem", { name: "✓ Poglavlje" })).toBeVisible();
    await page.getByRole("menuitem", { name: "Potpoglavlje" }).click();
    await expect(editor.locator("h3", { hasText: "Izmišljeno poglavlje" })).toBeVisible();
  });

  test("Prikaz makes the text on the screen larger, keeps it, and says export stays", async ({ page }) => {
    // The screen size is of the sheet in one piece; a paged sheet keeps the faculty's type (Daniel 7. 12.: pages on every width).
    await page.addInitScript(() => window.localStorage.setItem("ductura:editor:paged", "0"));
    await openEditor(page);
    const sheet = page.locator(".manuscript").first();
    const size = () => sheet.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    // The prototype scales continuous text with the writing area's content width (2.77cqw).
    const base = await sheet.evaluate((el) => {
      const area = el.closest("main")!;
      const style = getComputedStyle(area);
      const width = area.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      return Math.min(1.32 * rem, Math.max(1.09 * rem, width * 0.0277));
    });
    await expect.poll(size).toBeCloseTo(base, 1);
    await clickBarTool(page, "view", /^Prikaz ›/u);
    await page.getByRole("menuitem", { name: "Veći tekst (100 %)" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-text-size", "115");
    await expect(page.getByText("Tekst na zaslonu: 115 %. Izvoz i ispis ostaju po pravilima fakulteta.")).toBeVisible();
    await expect.poll(size).toBeCloseTo(base * 1.15, 1);
    await page.reload();
    await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    await expect(page.locator("html")).toHaveAttribute("data-text-size", "115");
    await expect.poll(size).toBeCloseTo(base * 1.15, 1);
    await clickBarTool(page, "view", /^Prikaz ›/u);
    await page.getByRole("menuitem", { name: "Manji tekst" }).click();
    await expect(page.locator("html")).not.toHaveAttribute("data-text-size", /.*/);
    await expect.poll(size).toBeCloseTo(base, 1);
  });

  test("no Brzi alati on a wide screen", async ({ page }) => {
    await openEditor(page);
    await expect(page.getByRole("toolbar", { name: "Brzi alati" })).toHaveCount(0);
  });
});

test.describe("ED-31 on a phone", () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test("the dock stays while writing, no Brzi alati, and Navod, Komentar and Za provjeru are in the bar's Više", async ({ page }) => {
    const editor = await openEditor(page);
    // STUD-1: the package keeps its bottom dock while typing and has no quick bar; the tools are in the bar and its Više.
    await expect(page.getByRole("toolbar", { name: "Brzi alati" })).toHaveCount(0);
    await expect(page.locator("[data-student-dock]")).toBeVisible();
    const bar = page.getByRole("toolbar", { name: "Oblikovanje teksta" });

    await page.keyboard.type("Izmišljena rečenica.");
    await bar.locator('[data-toolbar-action="undo"]').click();
    await expect(editor).not.toContainText("Izmišljena rečenica.");
    await bar.locator('[data-toolbar-action="redo"]').click();
    await expect(editor).toContainText("Izmišljena rečenica.");
    await expect(page.locator("[data-student-dock]")).toBeVisible();

    await bar.getByRole("button", { name: "Više", exact: true }).click();
    const more = (await page.getByRole("menuitem").allInnerTexts()).map((n) => n.trim());
    for (const name of ["Navod", "Komentar", "Za provjeru"]) expect(more.some((n) => n.startsWith(name)), `${name} in Više`).toBe(true);
  });
});
