// E08: a private note beside a paragraph, in the chapter's "Izvori" tab. It stays on the device and out of the text.
// Invented assignment, invented server.
import { expect, test, type Page } from "./fixtures/test";
import { skipGuide } from "./fixtures/guide";
import { me } from "./fixtures/me";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c36";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d36";
const SCOPE = "d".repeat(64);
const TAG = "f".repeat(64);
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

async function server(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: SCOPE, sessionTag: TAG }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o gradskim vrtovima", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
}

test.describe("E08 note beside a paragraph", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("follows its paragraph, is written by keyboard, stays on the device and out of the text", async ({ page }) => {
    await server(page);
    const sent: string[] = [];
    page.on("request", (request) => { sent.push(`${request.url()} ${request.postData() ?? ""}`); });
    await page.goto(PATH);
    const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
    await expect(editor).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    await editor.focus();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Ogledno poglavlje");
    await page.keyboard.press("Control+Alt+2");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Prvi ogledni odlomak o vrtovima.");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Drugi ogledni odlomak.");

    const rail = page.locator('aside[aria-label="Struktura rada"]');
    const group = rail.locator('details[data-rail-group="structure"]:not([open]) > summary');
    if (await group.count()) await group.click();
    await rail.locator('details[data-rail-section="chapter"] > summary').click();
    const coach = rail.locator("[data-chapter-coach]");
    // The section follows the chapter at the caret a moment after typing.
    await expect(rail.getByRole("group", { name: "Pomoć za poglavlje „Ogledno poglavlje”" })).toBeVisible();
    await coach.getByRole("tab", { name: "Izvori" }).click();
    const notes = coach.locator("[data-paragraph-notes]");
    const field = notes.getByLabel("Bilješka uz odlomak");
    await field.focus();
    await page.keyboard.type("Provjeriti godinu u zapisniku");
    await expect(field).toBeFocused();
    await expect(field).toHaveValue("Provjeriti godinu u zapisniku");
    await expect(editor).not.toContainText("Provjeriti godinu");

    // The caret moves to the other paragraph: its own empty note, and the first one stays reachable by keyboard.
    await editor.getByText("Prvi ogledni odlomak o vrtovima.").click();
    await expect(field).toHaveValue("");
    const back = notes.getByRole("button", { name: "Idi na odlomak: Drugi ogledni odlomak." });
    await back.focus();
    await page.keyboard.press("Enter");
    await expect(editor).toBeFocused();
    await expect(field).toHaveValue("Provjeriti godinu u zapisniku");

    // It is there after a reload, from this device only.
    await page.waitForTimeout(2_500);
    expect(sent.filter((line) => decodeURIComponent(line).includes("Provjeriti godinu"))).toEqual([]);
    const stored = await page.evaluate(() => Object.entries(localStorage)
      .filter(([key]) => key.startsWith("ductura.editor.left.block-note:")).map(([, value]) => value).join(""));
    expect(stored).toContain("Provjeriti godinu");
  });
});
