import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { BLOCKING, setTheme, settle, WCAG_TAGS } from "./a11y/check";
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

// ED-POB-145, TEH-62: aligned equations numbered (1a) and (1b), Tab through a matrix, and the count of atoms and charge
// of a reaction. Pictures for docs/snimke/formula-blokovi are taken with SNIMKE=1.
const shots = process.env.SNIMKE === "1" ? "../../docs/snimke/formula-blokovi" : null;
const ALIGNED = "\\begin{align} x+y &= 2 \\\\ x-y &= 0 \\end{align}";

for (const width of [1440, 390] as const) {
  for (const theme of ["light", "dark"] as const) {
    test.describe(`${width} ${theme}`, () => {
      test.use({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });

      test("sub numbers, the balance of a reaction and Tab through a matrix", async ({ page }) => {
        const editor = await openWork(page);
        await setTheme(page, theme);
        const name = `${width}-${theme === "dark" ? "tamna" : "svijetla"}.png`;
        const shot = async (state: string) => {
          if (!shots) return;
          mkdirSync(shots, { recursive: true });
          await settle(page);
          await page.screenshot({ path: `${shots}/${state}-${name}` });
        };
        const formula = editor.locator("[data-formula]").first();
        await formula.scrollIntoViewIfNeeded();
        await shot("prije");
        const dialog = page.getByRole("dialog", { name: "Formula", exact: true });
        const field = dialog.getByRole("textbox", { name: /^Zapis/u, includeHidden: true });
        const write = async (tex: string) => {
          await formula.dblclick();
          await dialog.locator("summary").click();
          await field.fill(tex);
        };
        const save = dialog.getByRole("button", { name: "Potvrdi" });

        await write(ALIGNED);
        await save.click();
        await expect(dialog).toHaveCount(0);
        await expect(formula).toHaveAttribute("data-subnumbered", "");
        await expect(formula.locator(".katex-html .katex-tag")).toContainText(/a\).*b\)/u);
        await formula.scrollIntoViewIfNeeded();
        await shot("poslije-poravnate");

        await write("\\ce{2H2 + O2 -> H2O}");
        const note = dialog.locator("[data-formula-balance]");
        await expect(note).toContainText("Strane se razlikuju");
        await field.fill("\\ce{2H2 + O2 -> 2H2O}");
        await expect(note).toContainText("Atomi i naboj jednaki su");
        await note.scrollIntoViewIfNeeded();
        await shot("poslije-reakcija");
        await settle(page);
        const { violations } = await new AxeBuilder({ page }).include("dialog[open]").withTags(WCAG_TAGS).analyze();
        expect(violations.filter(({ impact }) => BLOCKING.includes(impact!)).map(({ id }) => id)).toEqual([]);

        await dialog.getByRole("button", { name: "Očisti" }).click();
        await dialog.getByRole("tab", { name: "Matrice i sustavi", exact: true }).click();
        await dialog.getByRole("button", { name: "matrica 2×2", exact: true }).click();
        const cells = dialog.locator("[data-place]");
        await expect(cells.nth(0)).toBeFocused();
        for (const at of [1, 2, 3]) {
          await page.keyboard.press("Tab");
          await expect(cells.nth(at)).toBeFocused();
        }
        await page.keyboard.press("Shift+Tab");
        await expect(cells.nth(2)).toBeFocused();
      });
    });
  }
}
