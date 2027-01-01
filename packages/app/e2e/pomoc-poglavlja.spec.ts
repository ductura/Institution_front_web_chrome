// ED-36 (paritet-editor-2 PRIJEDLOG #5, C-02/C-03/C-05): the chapter panel shows the writing help of the
// chapter under the cursor: its role, "Što ovdje ide", and the review that marks it "gotovo".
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

test.describe("ED-36 writing help of a chapter", () => {
  // A computer's width with the rail as a column (ED-STUD-LIST-VELICINA: the rail is a drawer up to 1410 px).
  test.use({ viewport: { width: 1440, height: 900 } });

  test("a new chapter gets its role and advice, and the review marks it gotovo", async ({ page }) => {
    await server(page);
    await page.goto(PATH);
    const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
    await expect(editor).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    await editor.focus();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Uvod");
    await page.keyboard.press("Control+Alt+2");
    // The template (L7) already opens with an "Uvod" chapter; the one typed here is the last.
    await expect(editor.locator("h2", { hasText: "Uvod" }).last()).toBeVisible();

    // The chapter's sheet is the folded section "Ovo poglavlje" under the structure list (as the prototype's accordion).
    // STUD-2: in the student's column the section sits in the package's row "Struktura rada"; open that row first when it is there.
    const group = page.locator('aside[aria-label="Struktura rada"] details[data-rail-group="structure"]:not([open]) > summary');
    if (await group.count()) await group.click();
    await page.locator('aside[aria-label="Struktura rada"] details[data-rail-section="chapter"] > summary').click();
    // The help under the chapter's own row, and its deadline and tasks.
    const coach = page.locator('aside[aria-label="Struktura rada"] [data-chapter-coach]');
    await expect(coach).toHaveCount(1);
    await expect(coach.getByLabel("Uloga poglavlja")).toHaveValue("uvod");
    await coach.getByRole("tab", { name: "Plan" }).click();
    await coach.getByLabel("Novi zadatak").fill("Provjeriti razdoblje");
    await coach.getByLabel("Novi zadatak").press("Enter");
    await expect(coach.getByText("Provjeriti razdoblje")).toBeVisible();
    const help = page.locator("[data-chapter-help]");
    await expect(help).toBeVisible();
    await expect(help.getByLabel("Uloga poglavlja")).toHaveValue("uvod");
    await expect(help.getByText("Što ovdje ide")).toBeVisible();
    // ED-POGLAVLJE-BEZ-OKVIRA: plain text in the rail, no frame and no ground of its own.
    const guide = help.locator(":scope > details").first();
    await expect(guide).toHaveCSS("border-left-width", "0px");
    await expect(guide).toHaveCSS("border-right-width", "0px");
    await expect(guide).toHaveCSS("border-bottom-width", "0px");
    await expect(guide).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    // The mentor label sits on its own line above its text.
    const mentor = help.locator("[data-chapter-mentor]");
    const labelBox = await mentor.locator("> b").boundingBox();
    const textBox = await mentor.locator("> span").boundingBox();
    expect(textBox!.y).toBeGreaterThanOrEqual(labelBox!.y + labelBox!.height);

    // Opening the section moved the focus to its summary; back into the typed chapter's heading.
    await editor.locator("h2", { hasText: "Uvod" }).last().click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Ogledni gradski vrtovi rastu u svakom kvartu.");
    // The review shows once the chapter has words: a quiet text button, no browser box.
    const reviewButton = help.getByRole("button", { name: "Pregledaj poglavlje" });
    await expect(reviewButton).toHaveCSS("border-top-width", "0px");
    await expect(reviewButton).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await reviewButton.click();
    const review = page.getByRole("dialog", { name: "Pregled poglavlja" });
    await expect(review).toBeVisible();
    await review.getByRole("button", { name: "Ipak označi gotovo" }).click();
    await expect(review).toBeHidden();
    // EDF-1: the chapter's state is in the "⋯" menu of its row (the cursor is still in the typed "Uvod").
    await page.getByRole("button", { name: /^Radnje za poglavlje: .*Uvod/ }).last().click();
    // The state is the prototype's group of pills; the chosen one is pressed.
    await expect(page.getByRole("dialog", { name: "Više radnji nad poglavljem" }).getByRole("group", { name: "Stanje poglavlja" })
      .getByRole("button", { name: "gotovo", exact: true })).toHaveAttribute("aria-pressed", "true");
    // ED-POB-49: the student's own status stays after the work is opened again.
    const states = page.getByRole("dialog", { name: "Više radnji nad poglavljem" }).getByRole("group", { name: "Stanje poglavlja" });
    await states.getByRole("button", { name: "za pregled", exact: true }).click();
    await expect(states.getByRole("button", { name: "za pregled", exact: true })).toHaveAttribute("aria-pressed", "true");
    if (process.env.SHOTS) await page.screenshot({ path: "../../docs/snimke/status-poglavlja/status-1440.png", clip: { x: 0, y: 0, width: 600, height: 450 } });
    await page.reload();
    await expect(editor.locator("h2", { hasText: "Uvod" }).last()).toBeVisible({ timeout: 20_000 });
    await editor.locator("h2", { hasText: "Uvod" }).last().click();
    await page.getByRole("button", { name: /^Radnje za poglavlje: .*Uvod/ }).last().click();
    await expect(states.getByRole("button", { name: "za pregled", exact: true })).toHaveAttribute("aria-pressed", "true");
  });
});
