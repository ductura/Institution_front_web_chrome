// ED-NOV-20: the chapter overview lists every chapter as a row; a move reorders the document and undo brings it back.
import { createHash } from "node:crypto";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { setTheme } from "./a11y/check";
import { clickBarTool } from "./fixtures/bar-tool";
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
const chapterA = { id: id(3), title: "Prvi sintetički ogled" };
const chapterB = { id: id(5), title: "Drugi sintetički ogled" };
const documentFor = (deep: boolean) => canonicalizeJcs({
  schemaVersion: 4,
  nodes: [
    heading(1, 1, "Uvodna analiza"),
    paragraph(2, "Ovdje stoji poveznica: "),
    heading(3, 2, chapterA.title),
    paragraph(4, "A: Pokusni rezultat."),
    heading(5, 2, chapterB.title),
    paragraph(6, "B: Pokusni rezultat."),
    ...(deep ? [heading(7, 3, "Treća razina pokusa"), paragraph(8, "Zaključak pokusa.")] : []),
  ],
  sources: [],
});

async function openWork(page: Page, deep = false) {
  const jcs = documentFor(deep);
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

const SHOTS = process.env.SHOTS === "1" ? "../../docs/snimke/pregled-poglavlja" : null;
const panel = (page: Page) => page.getByRole("dialog", { name: "Struktura rada", exact: true }).locator("[data-draft-panel]");
const headings = (page: Page) => page.locator(".ProseMirror h1, .ProseMirror h2").allTextContents();

for (const width of [1440, 820, 390]) {
  test(`chapter overview at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
    const editor = await openWork(page);
    const before = await headings(page);
    await clickBarTool(page, "view", /^Prikaz ›/u);
    await page.getByRole("menuitem", { name: "Nacrt rada", exact: true }).click();

    const rows = panel(page).locator("li[data-chapter]");
    await expect(rows).toHaveCount(before.length);
    for (const [i, title] of before.entries()) await expect(rows.nth(i).locator("button").first()).toContainText(title);
    await expect(rows.first().locator("[data-chapter-excerpt]")).not.toBeEmpty();

    if (SHOTS) {
      for (const theme of ["light", "dark"] as const) {
        await setTheme(page, theme);
        await page.screenshot({ path: `${SHOTS}/${width}-${theme === "light" ? "svijetla" : "tamna"}.png` });
      }
    }

    const down = rows.nth(1).getByRole("button", { name: "Premjesti poglavlje dolje" });
    await down.focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => headings(page)).not.toEqual(before);
    await page.keyboard.press("Escape");
    await editor.focus();
    await page.keyboard.press("Control+z");
    await expect.poll(() => headings(page)).toEqual(before);
  });
}
