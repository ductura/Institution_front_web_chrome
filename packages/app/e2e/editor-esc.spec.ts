// ED-OGL-23: in the student's editor one Esc closes one layer, the innermost first, and the focus goes back to what
// opened it; with nothing open it leaves focus mode, then reading, chooses the block, then leaves the sheet. Invented work, invented server.
import { createHash } from "node:crypto";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { allTools, pressTool } from "./fixtures/bar-tool";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const paragraph = (n: number, value: string) => ({
  type: "paragraph",
  id: id(n),
  children: [{ type: "text", text: value, marks: [] }],
});
const heading = (n: number, level: number, value: string) => ({ ...paragraph(n, value), type: "heading", level });
const FIRST = "Ovdje stoji ogledni odlomak o vjetrenjačama.";
const jcs = canonicalizeJcs({
  schemaVersion: 4,
  nodes: [
    heading(1, 1, "Uvodna analiza"),
    paragraph(2, FIRST),
    heading(3, 2, "Prvi sintetički ogled"),
    paragraph(4, "Pokusni rezultat."),
  ],
  sources: [],
});

async function open(page: Page) {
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

const more = (page: Page) => page.getByRole("toolbar", { name: "Oblikovanje teksta" }).getByRole("button", { name: "Svi alati i naredbe", exact: true });

for (const width of [1440, 400]) {
  test.describe(`Esc at ${width} px`, () => {
    test.use({ viewport: { width, height: 900 } });

    test("Svi alati closes alone and gives the focus back to its button", async ({ page }) => {
      const editor = await open(page);
      await editor.focus();
      await page.keyboard.press("Control+f");
      const find = page.locator("[data-find-replace]");
      await expect(find).toBeVisible();

      await more(page).press("Enter");
      await expect(allTools(page).dialog).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(allTools(page).dialog).toBeHidden();
      await expect(more(page)).toBeFocused();
      // The find row was open under the window: it waits for a press of its own, also one made in the text.
      await expect(find).toBeVisible();
      await editor.focus();
      await page.keyboard.press("Escape");
      await expect(find).toHaveCount(0);
      await expect(editor).toBeFocused();
    });

    test("leaves focus mode, then Čitanje, chooses the block, then leaves the sheet, one step per press", async ({ page }) => {
      const editor = await open(page);
      const text = page.locator(".editor-surface .ProseMirror").first();
      const focusMode = page.locator('[data-focus="true"]');
      if (width === 1440) {
        await page.getByRole("navigation", { name: "Način rada" }).getByRole("button", { name: "Čitanje" }).click();
      } else {
        await more(page).click();
        await pressTool(page, allTools(page).list.getByRole("option", { name: /^Čitanje\b/u }).first());
        await expect(allTools(page).dialog).toBeHidden();
      }
      await expect(text).toHaveAttribute("contenteditable", "false");
      // On a button of the tool row the first Esc goes back to the text (toolbar-targets); here the focus is nowhere.
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.keyboard.press("Control+.");
      await expect(focusMode).toHaveCount(1);

      await page.keyboard.press("Escape");
      await expect(focusMode).toHaveCount(0);
      await expect(text).toHaveAttribute("contenteditable", "false");
      await page.keyboard.press("Escape");
      await expect(text).toHaveAttribute("contenteditable", "true");

      await editor.focus();
      await expect(editor).toBeFocused();
      // ED-POB-03: from a caret Esc first chooses its block, and only the next one leaves the sheet.
      await page.keyboard.press("Escape");
      await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe("Pokusni rezultat.");
      await expect(editor).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(editor).not.toBeFocused();
      await expect(editor).toContainText("Pokusni rezultat.");
      await expect(editor).toContainText(FIRST);
    });

    test("the offer after a paste closes and the pasted text stays", async ({ page }) => {
      const editor = await open(page);
      const pasted = "jedan ogledni mlin stoji";
      await editor.locator(`[data-node-id="${id(2)}"]`).click();
      await page.keyboard.press("End");
      await editor.evaluate((el, plain) => {
        const data = new DataTransfer();
        data.setData("text/html", `<span> ${plain}</span>`);
        data.setData("text/plain", ` ${plain}`);
        el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
      }, pasted);
      const offer = page.getByRole("group", { name: "Zalijepljeno. Što je ovo?" });
      await expect(offer).toBeVisible();

      await page.keyboard.press("Escape");
      await expect(offer).toHaveCount(0);
      await expect(editor).toContainText(pasted);
      // That press belonged to the offer, so the writing goes on.
      await expect(editor).toBeFocused();
    });
  });
}

test.describe("Esc with a menu open on another layer", () => {
  test("400: the chapter menu closes before the drawer it is in, also while the key is held", async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 900 });
    await open(page);
    const opener = page.locator('[data-student-dock=""] [data-dock="contents"]');
    const drawer = page.locator('dialog[data-drawer-side="left"]');
    const menu = drawer.locator("[data-chapter-sheet]");
    await opener.focus();
    await page.keyboard.press("Enter");
    await expect(drawer).toBeVisible();
    await drawer.getByRole("button", { name: /Radnje za poglavlje: .*Prvi sintetički ogled/u }).click();
    await expect(menu).toBeVisible();

    // Playwright sends the second and third down of a key that is not released as repeats.
    await page.keyboard.down("Escape");
    await expect(menu).toBeHidden();
    await page.keyboard.down("Escape");
    await page.keyboard.down("Escape");
    await page.keyboard.up("Escape");
    await expect(drawer).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test("1440: Više closes before the selection bubble, the bubble before the sheet, also while the key is held", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const editor = await open(page);
    await editor.locator(`[data-node-id="${id(2)}"]`).click();
    await page.keyboard.press("End");
    await page.keyboard.press("Shift+Home");
    const bubble = page.locator("[data-selection-bubble]");
    await expect(bubble).toBeVisible();
    await bubble.locator('[data-act="menu-more"]').click();
    const menu = bubble.locator("[data-more-pop]");
    await expect(menu).toBeVisible();

    await page.keyboard.down("Escape");
    await expect(menu).toHaveCount(0);
    await page.keyboard.down("Escape");
    await page.keyboard.down("Escape");
    await page.keyboard.up("Escape");
    await expect(bubble).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(bubble).toHaveCount(0);
    await expect(editor).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(editor).not.toBeFocused();
  });
});
