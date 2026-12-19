import { createHash } from "node:crypto";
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

test.use({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });

for (const [label, digits, tex] of [
  ["razlomak", "12", "\\frac{1}{2}"],
  ["matrica 2×2", "1234", "\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}"],
] as const) {
  test(`360 px: complete ${label} by touch without Tab`, async ({ page }) => {
    const editor = await openWork(page);
    await editor.locator("p").first().tap();
    const dock = page.locator('[data-student-dock=""]');
    await dock.getByRole("button", { name: "Umetni", exact: true }).tap();
    // The sample's Umetni opens as a dialog of buttons; the block formula, not "Formula unutar retka".
    await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: "Formula", exact: true }).tap();
    const dialog = page.getByRole("dialog", { name: "Formula", exact: true });
    const field = dialog.getByRole("textbox", { name: /^Zapis/u });
    const next = dialog.getByRole("button", { name: "Sljedeće polje" });
    const save = dialog.getByRole("button", { name: "Spremi" });
    await dialog.getByRole("button", { name: label, exact: true }).tap();
    for (const [index, digit] of Array.from(digits).entries()) {
      await expect(save).toBeDisabled();
      if (index > 0) {
        expect((await next.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await next.tap();
      }
      await expect(field).toBeFocused();
      expect(await field.evaluate((el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd))).toBe("□");
      await page.keyboard.insertText(digit);
    }
    await expect(next).toHaveCount(0);
    await expect(field).toHaveValue(tex);
    await expect(save).toBeEnabled();
    if (digits.length === 4) {
      await expect(dialog.locator(".katex-html")).toBeHidden();
      const cells = dialog.locator("math mtd");
      await expect(cells).toHaveCount(4);
      const positions = await cells.evaluateAll(items => items.map(el => {
        const { top, bottom, left, right, width, height } = el.getBoundingClientRect();
        return { top, bottom, left, right, width, height };
      }));
      for (const box of positions) {
        expect(box.width).toBeGreaterThan(0);
        expect(box.height).toBeGreaterThan(0);
      }
      expect(positions[0]!.right).toBeLessThanOrEqual(positions[1]!.left);
      expect(positions[0]!.bottom).toBeLessThanOrEqual(positions[2]!.top);
    }
    await save.tap();
    await expect(dialog).toHaveCount(0);
    await expect.poll(() => editor.locator("[data-formula]").evaluateAll(nodes =>
      nodes.map(node => node.getAttribute("data-tex")))).toContain(tex);
  });
}
