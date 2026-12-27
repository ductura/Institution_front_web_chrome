// ED-POB-04, ED-POB-104: "Svi alati" and "/" find a tool by the name Word and LibreOffice use, and say where the tool is.
// All invented.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { axe, setTheme } from "./a11y/check";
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

/** The work open, with the caret in a new empty line under its first paragraph. */
async function newLine(page: Page) {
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
  await editor.locator("p").first().click();
  await page.keyboard.press("Control+End");
  // The browser reports a moved caret a moment after the key; an Enter before that splits the paragraph at the old place.
  await expect.poll(() => editor.evaluate((el) => {
    const { anchorNode, anchorOffset } = getSelection()!;
    const rest = document.createRange();
    rest.selectNodeContents(el.querySelector("p")!);
    rest.setStart(anchorNode!, anchorOffset);
    return rest.toString();
  })).toBe("");
  await editor.evaluate(() => new Promise((done) => { requestAnimationFrame(() => { requestAnimationFrame(done); }); }));
  await page.keyboard.press("Enter");
  return editor;
}

const SHOTS = process.env.SNIMKE;
if (SHOTS) test.use({ deviceScaleFactor: 2 });

for (const [width, height] of [[390, 844], [1440, 900]] as const) test.describe(`${width}px`, () => {
  test.use({ viewport: { width, height }, ...(width === 390 ? { isMobile: true, hasTouch: true } : {}) });
  test(`the names of Word find our tools at ${width}px`, async ({ page }, info) => {
    test.setTimeout(60_000);
    await newLine(page);
    const look = async (name: string) => {
      for (const theme of ["light", "dark"] as const) {
        await setTheme(page, theme);
        await axe(page, info, `trazenje-${name}-${width}-${theme}`);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}-${theme === "light" ? "svijetla" : "tamna"}.png` });
      }
    };
    await page.keyboard.type("/bibliografija");
    await expect(page.getByRole("option", { name: /\/navod/ })).toBeVisible();
    await look("kosa");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+k");
    const search = page.getByRole("combobox", { name: "Pretraži naredbe" });
    await expect(search).toBeVisible();
    await search.fill("caption");
    await expect(page.getByRole("option").first()).toContainText("U skupini Umetni");
    await look("alati");
  });

  test(`what is typed right after Ctrl+K searches and never touches the selected text at ${width}px`, async ({ page }) => {
    const editor = await newLine(page);
    await page.keyboard.type("Ovaj redak ostaje.");
    await page.keyboard.press("Shift+Home");
    await page.keyboard.press("Control+k");
    await page.keyboard.type("umetni tablicu");
    await expect(page.getByRole("combobox", { name: "Pretraži naredbe" })).toHaveValue("umetni tablicu");
    await expect(editor.getByText("Ovaj redak ostaje.", { exact: true })).toHaveCount(1);
  });
});
