// ED-POB-121: a decimal tab stop with dot leaders aligns two numbers; a horizontal line is put in and undone. Sample text.
import { createHash } from "node:crypto";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { REVISION_ZERO_V5_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { axe } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { clickBarTool } from "./fixtures/bar-tool";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const SHOTS = process.env.SNIMKE;
if (SHOTS) test.use({ deviceScaleFactor: 2 });

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const node = (n: number, type: "heading" | "paragraph", text: string) =>
  ({ type, ...(type === "heading" && { level: 1 }), id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, "0")}`, children: [{ type: "text", text, marks: [] }] });

async function openWork(page: Page) {
  const jcs = canonicalizeJcs({ schemaVersion: 5, sources: [], nodes: [
    node(1, "heading", "Uvod"),
    node(2, "paragraph", "Prvi ogledni iznos"),
    node(3, "paragraph", "Drugi ogledni iznos"),
  ] });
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
      ...result, workKind: "text", workSchemaVersion: 5, revisionZeroHash: REVISION_ZERO_V5_SHA256,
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

test("a decimal tab stop aligns numbers and a horizontal line is inserted and undone", async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const editor = await openWork(page);
  const rows = editor.locator(":scope > p");
  await rows.nth(0).click();
  await page.keyboard.press("Control+a");
  await page.getByRole("button", { name: "Stil odlomka" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Stil odlomka" });
  await dialog.getByRole("button", { name: "Dodaj mjesto" }).click();
  const stop = dialog.getByRole("group", { name: "Tabulatorska mjesta 1" });
  await stop.getByLabel("Položaj (cm)").fill("10");
  await stop.getByLabel("Poravnanje").selectOption({ label: "Po decimalnom zarezu" });
  await stop.getByLabel("Vodič").selectOption({ label: "Točkice" });
  if (SHOTS) {
    await stop.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/dijalog.png` });
  }
  await axe(page, info, "tab-stops-dialog");
  await dialog.getByRole("button", { name: "Primijeni" }).click();

  for (const [i, amount] of [[0, "5,25"], [1, "1250,5"]] as const) {
    await rows.nth(i).click();
    await page.keyboard.press("End");
    await page.keyboard.press("Tab");
    await page.keyboard.type(amount);
  }
  // The two commas stand under each other, wherever the text before them ends.
  const comma = (i: number) => rows.nth(i).evaluate((p) => {
    const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      const at = node.textContent!.indexOf(",");
      if (at < 0) continue;
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + 1);
      return range.getBoundingClientRect().left;
    }
    return NaN;
  });
  await expect.poll(async () => Math.abs((await comma(0)) - (await comma(1)))).toBeLessThan(2);
  await expect(editor.locator("[data-tab-stop]")).toHaveCount(2);
  await expect(editor.locator("[data-tab-stop]").first()).toHaveCSS("border-bottom-style", "dotted");

  await rows.nth(1).click();
  await clickBarTool(page, "insert", /^Umetni/u);
  await page.getByRole("menuitem", { name: "Vodoravna crta" }).or(page.getByRole("button", { name: "Vodoravna crta" })).click();
  const rule = editor.locator("hr");
  await expect(rule).toHaveCount(1);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/tabulatori-i-crta.png` });
  await page.keyboard.press("Control+z");
  await expect(rule).toHaveCount(0);
  await page.keyboard.press("Control+y");
  await expect(rule).toHaveCount(1);
  await rule.click();
  await page.keyboard.press("Delete");
  await expect(rule).toHaveCount(0);
});
