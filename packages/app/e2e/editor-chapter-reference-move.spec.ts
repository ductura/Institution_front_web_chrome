import { createHash } from "node:crypto";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const paragraph = (n: number, value: string) => ({
  type: "paragraph",
  id: id(n),
  children: [{ type: "text", text: value, marks: [] }],
});
const heading = (n: number, level: number, value: string) => ({ ...paragraph(n, value), type: "heading", level });
const chapterA = { id: id(3), title: "Prvi sintetički ogled" };
const chapterB = { id: id(5), title: "Drugi sintetički ogled" };
const jcs = canonicalizeJcs({
  schemaVersion: 4,
  nodes: [
    heading(1, 1, "Izmišljena analiza"),
    paragraph(2, "Ovdje stoji poveznica: "),
    heading(3, 2, chapterA.title),
    paragraph(4, "A: Izmišljeni rezultat."),
    heading(5, 2, chapterB.title),
    paragraph(6, "B: Izmišljeni rezultat."),
  ],
  sources: [],
});

test.use({ viewport: { width: 430, height: 900 } });

test("chapter move updates the sheet TOC and live reference without changing the target", async ({ page }) => {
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

  const toc = page.getByRole("navigation", { name: "Sadržaj na listu" });
  const aBefore = /^1\.1\.?\s+Prvi sintetički ogled/u;
  const bBefore = /^1\.2\.?\s+Drugi sintetički ogled/u;
  const aAfter = /^1\.2\.?\s+Prvi sintetički ogled/u;
  const bAfter = /^1\.1\.?\s+Drugi sintetički ogled/u;
  await expect(toc.getByRole("button", { name: aBefore })).toBeVisible();
  await expect(toc.getByRole("button", { name: bBefore })).toBeVisible();

  await editor.locator(`[data-node-id="${id(2)}"]`).click();
  await page.keyboard.press("End");
  const insert = page.locator('button[data-tool="insert"]');
  if (await insert.isVisible()) await insert.click();
  else {
    await page.getByRole("toolbar", { name: "Oblikovanje teksta" })
      .getByRole("button", { name: "Više", exact: true }).click();
    await page.getByRole("menu", { name: "Više", exact: true })
      .getByRole("menuitem", { name: /^Umetni\b/u }).click();
  }
  await page.getByRole("dialog", { name: "Umetni", exact: true })
    .getByRole("button", { name: /^Unakrsna uputnica/u }).click();
  const picker = page.getByRole("dialog", { name: "Unakrsna referenca", exact: true });
  await picker.getByRole("button", { name: bBefore }).click();
  await expect(picker).toHaveCount(0);

  const marker = editor.locator("[data-cross-reference]");
  const target = editor.locator(`h2[data-node-id="${chapterB.id}"]`);
  await expect(marker).toHaveAttribute("data-target-id", chapterB.id);
  await expect(marker).toHaveText("poglavlje 1.2");

  // This is the documented chapter-move shortcut, not a direct editor command.
  // Viewport is phone-sized, with a simulated hardware keyboard.
  await target.click();
  await page.keyboard.press("Alt+Shift+ArrowUp");
  await expect(toc.getByRole("button", { name: aAfter })).toBeVisible();
  await expect(toc.getByRole("button", { name: bAfter })).toBeVisible();
  await expect(marker).toHaveText("poglavlje 1.1");
  await expect(marker).toHaveAttribute("data-target-id", chapterB.id);

  await marker.click();
  await expect(picker).toContainText(chapterB.title);
  await picker.getByRole("button", { name: "Idi na cilj" }).click();
  await expect(picker).toHaveCount(0);
  await expect(editor).toBeFocused();
  await expect.poll(() => target.evaluate((node) => {
    const anchor = node.ownerDocument.getSelection()?.anchorNode;
    return !!anchor && node.contains(anchor);
  })).toBe(true);

  await page.keyboard.press("ControlOrMeta+z");
  await expect(toc.getByRole("button", { name: aBefore })).toBeVisible();
  await expect(toc.getByRole("button", { name: bBefore })).toBeVisible();
  await expect(marker).toHaveText("poglavlje 1.2");
  await expect(marker).toHaveAttribute("data-target-id", chapterB.id);
});
