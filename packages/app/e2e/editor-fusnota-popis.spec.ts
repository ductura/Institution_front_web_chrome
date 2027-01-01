// ED-POB-39: every footnote under "Prikazi i fusnote" opens its own window for editing.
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
const first = manuscript.nodes.find((node) => node.type === "paragraph");
if (first?.type !== "paragraph") throw new Error("the fixture has no paragraph");
first.children.push({ type: "footnote", text: "Izmišljena bilješka o kompostu." });
const jcs = canonicalizeJcs(manuscript);

/** The work open; every save it sends goes to `saved`. */
async function openWork(page: Page, saved: string[] = []) {
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") { saved.push(request.postData() ?? "{}"); return; }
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

const SHOTS = "../../docs/snimke/ED-POB-39";

for (const width of [1440, 390] as const) {
  test(`a footnote is edited from the list at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const editor = await openWork(page);
    if (width < 1100) await page.getByRole("button", { name: "Sadržaj", exact: true }).last().click();
    for (const name of ["Struktura rada", "Prikazi i fusnote"]) {
      const summary = page.locator("summary", { hasText: name }).last();
      if (await summary.count() === 0) await page.getByRole("button", { name, exact: true }).last().click();
      else await summary.click();
    }
    const edit = page.getByRole("button", { name: "Uredi fusnotu 1", exact: true });
    await edit.scrollIntoViewIfNeeded();
    if (process.env.SHOTS) {
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: `${SHOTS}/popis-${width}-tamna.png` });
    }
    await edit.click();
    const field = page.getByRole("dialog").getByRole("textbox");
    await expect(field).toContainText("Izmišljena bilješka o kompostu.");
    await field.press("End");
    await page.keyboard.insertText(" Dopunjeno.");
    await page.getByRole("dialog").getByRole("button", { name: "Spremi", exact: true }).click();
    await expect(editor.locator("[data-footnote]")).toHaveCount(1);
    await editor.locator("[data-footnote]").dblclick();
    await expect(field).toContainText("Dopunjeno.");
  });
}
