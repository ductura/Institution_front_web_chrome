// ED-POB-99: "Pretvori u" from the menu in the text and from the table's bar, on a computer and on a phone. Every value is
// invented.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const id = (n: number) => `00000000-0000-4000-8000-0000000009${String(n).padStart(2, "0")}`;
const plain = (text: string) => ({ type: "text", text, marks: [] as object[] });
const document = {
  ...FIXTURE_V4,
  sources: [],
  nodes: [
    { type: "heading", id: id(10), level: 1, children: [plain("Ogledni rad")] },
    { type: "paragraph", id: id(11), children: [plain("Metoda")] },
    { type: "paragraph", id: id(12), children: [plain("Gredica | Broj")] },
    { type: "paragraph", id: id(13), children: [{ type: "text", text: "Sjeverna", marks: ["bold"] }, plain(" | 2")] },
    { type: "paragraph", id: id(14), children: [plain("Tvrdnja"), { type: "footnote", text: "Ogledna bilješka" }] },
    { type: "paragraph", id: id(15), children: [plain("Kraj rada.")] },
  ],
};

async function openWork(page: Page) {
  const jcs = canonicalizeJcs(document);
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
      documentHash: createHash("sha256").update(jcs).digest("hex"), document: Buffer.from(jcs).toString("base64"),
    } });
  });
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return editor;
}

const kinds = (page: Page) => page.getByRole("menu", { name: "Pretvori u" });
const line = (page: Page, text: string) => page.locator(".ProseMirror p").filter({ hasText: text });

test.describe("on a computer", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("a paragraph becomes a chapter, and a paragraph with a footnote says why it cannot", async ({ page }) => {
    const editor = await openWork(page);
    await line(page, "Metoda").click({ button: "right" });
    await page.getByRole("menuitem", { name: "Pretvori u…" }).click();
    await expect(kinds(page).getByRole("menuitem", { name: "Običan tekst" })).toBeDisabled();
    await kinds(page).getByRole("menuitem", { name: "Poglavlje", exact: true }).click();
    await expect(editor.locator("h2").filter({ hasText: "Metoda" })).toBeVisible();
    // The caret stays in the heading, so writing goes on at once.
    await page.keyboard.press("End");
    await page.keyboard.type(" rada");
    await expect(editor.locator("h2").filter({ hasText: "Metoda rada" })).toBeVisible();

    await line(page, "Tvrdnja").click({ button: "right", position: { x: 20, y: 10 } });
    await page.getByRole("menuitem", { name: "Pretvori u…" }).click();
    await kinds(page).getByRole("menuitem", { name: "Poglavlje", exact: true }).click();
    const refusal = page.getByRole("dialog", { name: "To se ne može pretvoriti" });
    await expect(refusal).toContainText("fusnotu");
    await refusal.getByRole("button", { name: "U redu" }).click();
    await expect(line(page, "Tvrdnja")).toHaveCount(1);
  });

  test("two lines become a table after the loss is shown, the title is asked for, and the table goes back to text", async ({ page }) => {
    const editor = await openWork(page);
    await line(page, "Gredica | Broj").click();
    await page.keyboard.press("Home");
    await page.keyboard.press("Shift+ArrowDown");
    await page.keyboard.press("Shift+End");
    await line(page, "Gredica | Broj").click({ button: "right", position: { x: 30, y: 10 } });
    await page.getByRole("menuitem", { name: "Pretvori u…" }).click();
    await kinds(page).getByRole("menuitem", { name: "Tablica" }).click();
    const losses = page.getByRole("dialog", { name: "Prije pretvaranja" });
    await expect(losses).toContainText("Sav tekst ostaje.");
    await expect(losses.getByRole("listitem")).toHaveCount(1);
    await losses.getByRole("button", { name: "Pretvori" }).click();
    const table = editor.locator('[data-atom="table"]');
    await expect(table.locator("th")).toHaveText(["Gredica", "Broj"]);
    await expect(table.locator("td")).toHaveText(["Sjeverna", "2"]);
    const caption = page.getByRole("dialog", { name: "Natpis tablice" });
    await expect(caption.getByLabel("Naslov tablice")).toBeFocused();
    await page.keyboard.type("Broj biljaka");
    await page.keyboard.press("Enter");
    await expect(table.locator("caption")).toContainText("Broj biljaka");

    await table.locator("td").first().click();
    await page.getByRole("button", { name: "Pretvori u tekst" }).click();
    await expect(losses).toContainText("bez potvrđenog izvora");
    await losses.getByRole("button", { name: "Pretvori" }).click();
    await expect(table).toHaveCount(0);
    await expect(line(page, "Broj biljaka")).toHaveCount(1);
    await expect(line(page, "Sjeverna | 2")).toHaveCount(1);
    await expect(editor).toBeFocused();
    await page.keyboard.press("Control+z");
    await expect(table.locator("caption")).toContainText("Broj biljaka");
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("the list of kinds fits the screen and turns a line into a quote", async ({ page }) => {
    const editor = await openWork(page);
    await line(page, "Metoda").tap();
    // A long press arrives as this event.
    await line(page, "Metoda").evaluate((el) => {
      const { x, y } = el.getBoundingClientRect();
      el.dispatchEvent(new MouseEvent("contextmenu", { clientX: x + 20, clientY: y + 10, bubbles: true, cancelable: true }));
    });
    await page.getByRole("menuitem", { name: "Pretvori u…" }).tap();
    const box = (await kinds(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    expect(box.y).toBeGreaterThanOrEqual(56); // Under the page's own top bar.
    expect(box.y + box.height).toBeLessThanOrEqual(844);
    await kinds(page).getByRole("menuitem", { name: "Izdvojeni citat" }).tap();
    await expect(editor.locator('p[data-block="quote"]')).toHaveCount(1);
  });
});
