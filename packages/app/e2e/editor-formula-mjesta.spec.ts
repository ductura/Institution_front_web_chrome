import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { setTheme, settle } from "./a11y/check";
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
const jcs = canonicalizeJcs(manuscript);

async function openWork(page: Page) {
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") return;
    if (path.endsWith("/profile-tools")) return route.fulfill({ json: { tools: ["formula"] } });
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

// ED-POB-45: a click on a part of the drawn formula opens its field. Pictures for docs/snimke/ED-POB-45 are taken with SNIMKE=1.
const shots = process.env.SNIMKE === "1" ? "../../docs/snimke/ED-POB-45" : null;
const TEX = "\\sqrt{\\frac{{x}_{□}}{2}} + \\sum_{i=1}^{n} {{a}^{2}}";

for (const width of [1440, 820, 390] as const) {
  for (const theme of ["light", "dark"] as const) {
    test.describe(`${width} ${theme}`, () => {
      test.use({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });

      test("nested parts open their fields, Tab and Escape move on and back", async ({ page }) => {
        const editor = await openWork(page);
        await setTheme(page, theme);
        const formula = editor.locator("[data-formula]").first();
        await formula.scrollIntoViewIfNeeded();
        await formula.dblclick();
        const dialog = page.getByRole("dialog", { name: "Formula", exact: true });
        await dialog.getByText("Napišite ili ispravite zapis sami").click();
        await dialog.getByLabel("Zapis formule (LaTeX)").fill(TEX);
        const drawing = dialog.getByRole("group", { name: "Pregled formule" });
        // The innermost mark under the pointer wins: the empty index inside the fraction inside the root.
        await drawing.locator("math [data-formula-place]", { hasText: /^□$/ }).click();
        await expect(dialog.locator('[data-place="sub"]')).toBeFocused();
        await expect(dialog.locator("[data-formula-where]")).toHaveText("indeks (dolje), prazno");
        await drawing.locator("math [data-formula-place]", { hasText: /^2$/ }).first().click();
        await expect(dialog.locator('[data-place="den"]')).toBeFocused();
        // A numerator that holds a part is shown drawn; its TeX is there only for who asks.
        const part = dialog.getByRole("button", { name: "Brojnik: otvori dio „potencija i indeks”" });
        await expect(part).toBeInViewport({ ratio: 1 });
        await expect(dialog.locator('[data-place="num"]')).toBeHidden();
        if (shots) {
          mkdirSync(shots, { recursive: true });
          await settle(page);
          await page.screenshot({ path: `${shots}/polje-${width}-${theme === "dark" ? "tamna" : "svijetla"}.png` });
        }
        const tex = dialog.getByRole("button", { name: "Brojnik: zapis TeX" });
        await tex.click();
        await expect(dialog.locator('[data-place="num"]')).toHaveValue("{x}_{□}");
        await tex.click();
        // The parts stand under the fields, where the drawing that stays in place cannot cover them.
        const parts = dialog.getByRole("group", { name: "Dijelovi formule" });
        expect((await parts.boundingBox())!.y).toBeGreaterThan((await part.boundingBox())!.y);
        await dialog.locator('[data-place="den"]').focus();
        await page.keyboard.press("Tab");
        await expect(dialog.locator('[data-place="sub"]')).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(drawing).toBeFocused();
        await expect(dialog).toBeVisible();
        await drawing.locator("math [data-formula-place]", { hasText: /^2$/ }).first().click();
        await part.click();
        await expect(dialog.locator('[data-place="sub"]')).toBeFocused();
        await page.keyboard.press("Escape");
        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
      });
    });
  }
}
