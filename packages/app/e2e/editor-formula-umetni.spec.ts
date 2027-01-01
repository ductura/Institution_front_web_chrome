import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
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
// The same work with every formula taken out, for a work that does not need the library to open.
const plain = { ...manuscript, nodes: manuscript.nodes.filter((node) => !JSON.stringify(node).includes('"formula"') && !JSON.stringify(node).includes('"inlineFormula"')) };

async function openWork(page: Page, document: typeof manuscript = plain) {
  const jcs = canonicalizeJcs(document);
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") return;
    if (path.endsWith("/profile-tools")) return route.fulfill({ json: { tools: [] } });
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

// The assignment names no profile tool, which is what a new assignment has: formulas are still one step away.
async function write(page: Page, tex: string) {
  const dialog = page.getByRole("dialog", { name: "Formula", exact: true });
  // The small window is replaced by the full one once it loads; the text field stands under "Zapis".
  await expect(dialog.getByRole("tablist")).toBeVisible();
  await dialog.locator("summary").click();
  await dialog.getByRole("textbox", { name: /^Zapis/u }).fill(tex);
  await dialog.getByRole("button", { name: "Potvrdi", exact: true }).click();
  await expect(dialog).toBeHidden();
}

test("Umetni offers the formula where the assignment names no tool", async ({ page }) => {
  const editor = await openWork(page);
  await editor.locator("p").first().click();
  await page.getByRole("button", { name: /^Umetni/u }).click();
  const insert = page.getByRole("dialog", { name: "Umetni", exact: true });
  const formula = insert.getByRole("button", { name: "Formula", exact: true });
  await expect(formula).toBeVisible();
  // The picture for docs/snimke/formula-umetni is taken with SNIMKE=1.
  if (process.env.SNIMKE === "1") {
    mkdirSync("../../docs/snimke/formula-umetni", { recursive: true });
    await page.screenshot({ path: "../../docs/snimke/formula-umetni/umetni-1440-svijetla.png" });
  }
  await formula.click();
  await write(page, "a^2+b^2");
  await expect(editor.locator('[data-formula][data-tex="a^2+b^2"] .katex')).toBeVisible();
});

test("Ctrl+K finds the formula and opens it, also after it was switched off", async ({ page }) => {
  await page.addInitScript(() => {
    const original = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key: string) {
      const kept = original.call(this, key);
      return kept ?? (key.startsWith("ductura:editor:addons:") ? '{"formula":false}' : null);
    };
  });
  const editor = await openWork(page);
  await editor.locator("p").first().click();
  await page.keyboard.press("Control+k");
  await page.keyboard.type("formula");
  await page.getByRole("option", { name: /^Formula(?! u)/u }).first().click();
  await write(page, "e^x");
  await expect(editor.locator('[data-tex="e^x"] .katex')).toBeVisible();
});
