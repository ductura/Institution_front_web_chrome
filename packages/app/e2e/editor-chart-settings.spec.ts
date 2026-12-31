// ED-POB-98: a new first table has taken the number printed under the existing chart.
import { createHash } from "node:crypto";
import { REVISION_ZERO_V5_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { setTheme } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

async function openStaleChart(page: Page) {
  const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
  const png = Buffer.from(await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 200;
    canvas.height = 100;
    canvas.getContext("2d")!.fillRect(50, 20, 50, 80);
    return canvas.toDataURL().split(",")[1]!;
  }), "base64");
  const attachmentSha256 = createHash("sha256").update(png).digest("hex");
  const jcs = canonicalizeJcs({ schemaVersion: 5, sources: [], nodes: [
    { type: "paragraph", id: id(1), children: [] },
    ...[2, 3].map(n => ({ type: "table", id: id(n), header: true, stripes: false, landscape: false,
      rows: [["Grad", "Broj"], [n === 2 ? "Rijeka" : "Osijek", String(n)]] })),
    { type: "image", id: id(4), attachmentId: id(5), attachmentSha256, widthPercent: 20, align: "center", landscape: false,
      source: "izrada autora prema Tablici 1", chartSource: { tableId: id(3), kind: "bar", tableSha256: "0".repeat(64) } },
    { type: "paragraph", id: id(6), children: [{ type: "text", text: "Poslije grafikona.", marks: [] }] },
  ] });
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const req = route.request(), path = new URL(req.url()).pathname;
    if (path === "/api/v1/evidence/commit") return;
    if (path === `/api/v1/work-attachments/${id(5)}`) return route.fulfill({ json: {
      attachmentId: id(5), attachmentSha256, imageBase64: png.toString("base64"),
      mediaType: "image/png", byteSize: png.length, pixelWidth: 200, pixelHeight: 100,
    } });
    const response = fake.answer("student", req.method(), path, req.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const opened = JSON.parse(response.body ?? "{}");
    delete opened.schemaVersion;
    return route.fulfill({ json: { ...opened, workKind: "text", workSchemaVersion: 5, revisionZeroHash: REVISION_ZERO_V5_SHA256,
      documentHash: createHash("sha256").update(jcs).digest("hex"), document: Buffer.from(jcs).toString("base64") } });
  });
  await page.goto(`/aplikacija${SCREENS.find(({ name }) => name === "student: rad")!.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  const tables = editor.locator('[data-atom="table"]');
  await expect(tables).toHaveCount(2);
  await skipGuide(page);
  const image = editor.locator("[data-image] canvas");
  await expect(image).toHaveAttribute("width", "200");
  return { editor, tables, image };
}

test("the chart edits its linked table after renumbering, leaving the old number alone", async ({ page }) => {
  const { tables, image } = await openStaleChart(page);
  await image.click();
  const group = page.getByRole("group", { name: "Vrsta grafikona (iz Tablice 2)" });
  await expect(group.getByRole("button", { name: "Osvježi kao stupce" })).toBeVisible();
  await expect(group.getByRole("button", { name: "Osvježi kao liniju" })).toBeVisible();
  await group.getByRole("button", { name: "Uredi tablicu…" }).click();
  await page.getByRole("dialog", { name: "Uredi tablicu" }).getByRole("button", { name: "Dodaj redak ispod" }).click();
  await expect(tables.first().locator("tr")).toHaveCount(2);
  await expect(tables.last().locator("tr")).toHaveCount(3);
  await expect(tables.last().locator("tr").last()).toContainText("Osijek");
});

// E20: the chart was drawn from other numbers than its table now holds, and says so before anyone chooses it.
const SHOTS = process.env.SNIMKE ? "../../docs/snimke/E20" : undefined;
for (const [width, height] of [[1440, 900], [820, 1180], [390, 844]] as const) test.describe(`${width}px`, () => {
  test.use({ viewport: { width, height }, ...(SHOTS ? { deviceScaleFactor: 2 } : {}) });
  test(`an outdated chart is marked on the sheet at ${width}px, not on paper`, async ({ page }) => {
    const { editor } = await openStaleChart(page);
    const note = editor.getByText("Podaci tablice su se promijenili. Osvježite grafikon.");
    await expect(note).toBeVisible();
    for (const theme of ["light", "dark"] as const) {
      await setTheme(page, theme);
      await note.scrollIntoViewIfNeeded();
      await expect(note).toBeVisible();
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${width}-${theme === "dark" ? "tamna" : "svijetla"}.png` });
    }
    await page.emulateMedia({ media: "print" });
    await expect(note).toBeHidden();
  });
});
