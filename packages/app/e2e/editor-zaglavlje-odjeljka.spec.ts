// ED-POB-123: head and foot of a section set in the dialog are seen on the drawn pages. Sample text.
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
    ...Array.from({ length: 30 }, (_, i) => node(i + 2, "paragraph", `Ogledni odlomak ${i + 1} o oglednoj temi.`)),
    node(40, "heading", "Rezultati"),
    node(41, "paragraph", "Zadnji ogledni redak."),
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

test("a section's head, foot and binding edge are drawn on its pages", async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const editor = await openWork(page);
  await expect(page.locator("article[data-pages]")).toBeVisible();
  const first = editor.locator(":scope > p").first();
  await first.click();
  const textLeft = () => first.evaluate((p) => p.getBoundingClientRect().left);
  const before = await textLeft();

  await clickBarTool(page, "insert", /^Umetni/u);
  await page.getByRole("menuitem", { name: "Postavke odjeljka" }).or(page.getByRole("button", { name: "Postavke odjeljka" })).click();
  const dialog = page.getByRole("dialog", { name: "Postavke odjeljka", exact: true });
  await dialog.getByLabel("Svoje zaglavlje").check();
  await dialog.getByRole("group", { name: "Stranice" }).getByLabel("Lijevo").first().selectOption({ label: "Naslov poglavlja" });
  await dialog.getByLabel("Svoje podnožje").check();
  await dialog.getByRole("group", { name: "Stranice" }).nth(1).getByLabel("Sredina").selectOption({ label: "Stranica X od Y" });
  await dialog.getByLabel("Rub za uvez (cm)").fill("1");
  await dialog.getByLabel("Brojevi stranica").selectOption({ label: "i, ii, iii" });
  await dialog.getByLabel("Položaj stranice").selectOption({ label: "Položeno" });
  await expect(dialog.getByText("Položene stranice vide se u preuzetom dokumentu.")).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/dijalog.png` });
  await axe(page, info, "running-dialog");
  await dialog.getByRole("button", { name: "Spremi" }).click();

  const foot = editor.locator(".ductura-page-gap__f[data-running]").first();
  await expect(foot).toContainText(/Stranica [ivx]+ od \d+/u);
  await expect(editor.locator(".ductura-page-gap__h[data-running]").first()).toBeVisible();
  await expect.poll(textLeft).toBeGreaterThan(before + 10);
  if (SHOTS) {
    await foot.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/stranice.png` });
  }

  await first.click();
  await page.keyboard.press("Control+z");
  await expect(editor.locator("[data-running]")).toHaveCount(0);
});
