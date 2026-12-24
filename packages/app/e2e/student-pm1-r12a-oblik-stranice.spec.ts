// F4-PM1-R12A (PM1-93, PM2-45): the student's editor shows the page format from the faculty rules under Prikaz,
// "Oblik stranice". It is read only: nothing to type into, nothing sent. Invented assignment, invented server.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { clickBarTool } from "./fixtures/bar-tool";
import { skipGuide } from "./fixtures/guide";
import { me } from "./fixtures/me";

const ID = "4d5e6f7a-8b9c-4dad-9e1f-2a3b4c5d6e72";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d72";
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

async function server(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: "d".repeat(64), sessionTag: "f".repeat(64) }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o riječnim lukama", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
}

test.use({ viewport: { width: 1280, height: 900 } });

test("PM1-R12A: Prikaz opens the read-only page format, which closes again and passes axe", async ({ page }) => {
  await server(page);
  const sent: string[] = [];
  // The empty sheet is seeded asynchronously. The first publication can still be blank.
  // Wait for the template itself before checking that view controls cause no further writes.
  const [initial] = await Promise.all([
    page.waitForResponse(response => {
      const request = response.request();
      if (request.method() !== "PUT" || !new URL(response.url()).pathname.startsWith("/api/v1/live/")) return false;
      const { nodes } = request.postDataJSON() as { nodes: { children?: unknown[] }[] };
      return nodes.some(node => node.children?.length);
    }),
    page.goto(PATH),
  ]);
  expect(initial.status()).toBe(200);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  page.on("request", (request) => { if (request.method() !== "GET" && request.url().includes("/api/")) sent.push(new URL(request.url()).pathname); });

  await clickBarTool(page, "view", /^Prikaz ›/u);
  await page.getByRole("menuitem", { name: "Oblik stranice" }).click();
  const dialog = page.getByRole("dialog").filter({ hasText: "Oblik stranice" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Pismo");
  await expect(dialog).toContainText("Margine");
  await expect(dialog).toContainText("Brojevi stranica");
  await expect(dialog).toContainText("Točan prijelom daje izvoz.");
  await expect(dialog.locator("input, textarea, select")).toHaveCount(0);
  const example = dialog.getByText("Isprobaj zaglavlja i podnožja po naslovima", { exact: true });
  await example.click();
  const header = dialog.getByRole("textbox", { name: "Zaglavlje" });
  await header.fill("Naslov samo za primjer");
  await expect(dialog.getByRole("figure", { name: "Ogledna stranica" })).toContainText("Naslov samo za primjer");
  await example.click();
  await expect(dialog.locator("input, textarea, select")).toHaveCount(0);
  await example.click();
  await expect(header).toHaveValue("Naslov samo za primjer");
  await example.click();
  await expect(dialog.locator("input, textarea, select")).toHaveCount(0);

  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations).toEqual([]);

  await dialog.getByRole("button", { name: "Zatvori" }).click();
  await expect(dialog).toHaveCount(0);
  // comments/list is a read sent as POST: the first one can come after the guide is closed when the run is slow.
  expect(sent.filter((path) => !path.includes("/evidence/") && path !== "/api/v1/comments/list")).toEqual([]);
});

test("the phone can reach the bibliography and return from View without the status bar", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await server(page);
  await page.goto(PATH);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await expect(page.locator("[data-sheet-bibliography]")).toBeAttached();
  const content = await editor.innerText();
  const jump = async () => {
    await clickBarTool(page, "view", /^Prikaz ›/u);
    await page.getByRole("menuitem", { name: "Idi na stranicu" }).click();
    const dialog = page.getByRole("dialog", { name: "Idi na stranicu" });
    await expect(dialog).toBeVisible();
    return dialog;
  };
  await (await jump()).getByRole("button", { name: "Literatura", exact: true }).click();
  await expect(page.locator("[data-sheet-bibliography]")).toBeInViewport();
  await (await jump()).getByRole("button", { name: "Vrati se na prethodno mjesto" }).click();
  await expect(page.getByRole("dialog", { name: "Idi na stranicu" })).toHaveCount(0);
  await expect(editor).not.toBeFocused();
  expect(await editor.innerText()).toBe(content);
});
