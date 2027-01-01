// NAR-10: "Poništi" right after a removed table and a moved chapter, and the key of a tool clicked three times.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import type { NodeId } from "../../editor-core/src/document/document/schema";
import { REVISION_ZERO_V4_SHA256, REVISION_ZERO_V5_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { clickBarTool } from "./fixtures/bar-tool";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";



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

async function openWork(page: Page, formatRules?: object, version: 4 | 5 = 4, from: typeof manuscript = manuscript) {
  const jcs = canonicalizeJcs({ ...from, schemaVersion: version });
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") return;
    if (formatRules && path.endsWith("/format-rules/v3")) return route.fulfill({ json: formatRules });
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    return route.fulfill({ json: {
      ...result, workKind: "text", workSchemaVersion: version, revisionZeroHash: version === 5 ? REVISION_ZERO_V5_SHA256 : REVISION_ZERO_V4_SHA256,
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

const cellOf = (page: Page, tableIndex: number, row: number, column: number) =>
  page.locator('[data-atom="table"]').nth(tableIndex).locator(`[data-row="${row}"][data-col="${column}"]`);
const rowsOf = (page: Page, tableIndex: number) => page.locator('[data-atom="table"]').nth(tableIndex).locator("tr");

// A second chapter at the end, so there is one to move.
manuscript.nodes.push({ type: "heading", id: "99999999-9999-4999-8999-999999999999" as NodeId, level: 2, children: [{ type: "text", text: "Drugo poglavlje", marks: [] }] });

test.use({ viewport: { width: 1440, height: 900 } });

test("a removed table is offered back", async ({ page }) => {
  const editor = await openWork(page);
  const tables = editor.locator('[data-atom="table"]');
  await expect(tables).toHaveCount(1);
  await tables.locator('[data-row="1"][data-col="0"]').click();
  await page.getByRole("button", { name: "Tablica ▾", exact: true }).click();
  await page.getByRole("menuitem", { name: /^Ukloni( tablicu)?$/u }).click();
  await expect(tables).toHaveCount(0);
  const offer = page.locator("[data-undo-offer]");
  await expect(offer).toContainText("Tablica je uklonjena.");
  await offer.getByRole("button", { name: "Poništi" }).click();
  await expect(tables).toHaveCount(1);
  await expect(offer).toHaveCount(0);
});

test("a moved chapter is offered back, until the next change", async ({ page }) => {
  const editor = await openWork(page);
  const headings = editor.locator("h2");
  const moved = headings.filter({ hasText: "Drugo poglavlje" });
  const first = await headings.first().textContent();
  await moved.click();
  await page.keyboard.press("Alt+Shift+ArrowUp");
  const offer = page.locator("[data-undo-offer]");
  await expect(offer).toContainText("Poglavlje je premješteno.");
  await offer.getByRole("button", { name: "Poništi" }).click();
  await expect(headings.first()).toHaveText(first!);
  await moved.click();
  await page.keyboard.press("Alt+Shift+ArrowUp");
  await expect(offer).toBeVisible();
  await page.keyboard.type("a");
  await expect(offer).toHaveCount(0);
});

test("Escape closes an open window before the offer, and the offer when no window is open", async ({ page }) => {
  const editor = await openWork(page);
  await editor.locator("h2").filter({ hasText: "Drugo poglavlje" }).click();
  await clickBarTool(page, "view", /^Prikaz ›/u);
  await page.getByRole("menuitem", { name: "Nacrt rada", exact: true }).click();
  const outline = page.getByRole("dialog", { name: "Struktura rada", exact: true });
  await outline.locator("li[data-chapter]").last().getByRole("button", { name: "Premjesti poglavlje gore" }).click();
  const offer = page.locator("[data-undo-offer]");
  await expect(offer).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(outline).toBeHidden();
  await expect(offer).toBeVisible();
  // Back in the text, with no window open, the key takes the offer away.
  await editor.locator("h2").first().click();
  await page.keyboard.press("Escape");
  await expect(offer).toHaveCount(0);
});

test("the third click on a tool suggests its key once", async ({ page }) => {
  const editor = await openWork(page);
  await editor.locator("p").first().click();
  const bold = page.getByRole("toolbar").getByRole("button", { name: "Podebljano", exact: true }).first();
  const tip = page.locator("[data-shortcut-tip]");
  await bold.click();
  await bold.click();
  await expect(tip).toHaveCount(0);
  await bold.click();
  await expect(tip).toContainText("Brže tipkovnicom: Ctrl+B (Podebljano).");
  const box = await tip.getByRole("button", { name: "Ne predlaži više" }).boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(24);
  await tip.getByRole("button", { name: "Zatvori" }).click();
  await bold.click();
  await expect(tip).toHaveCount(0);
});
