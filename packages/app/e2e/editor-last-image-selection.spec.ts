import { createHash } from "node:crypto";
import { REVISION_ZERO_V5_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { settle } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

test("a mouse click keeps the last image selected after two tables", async ({ page }) => {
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
  const handle = editor.locator("[data-image-resize]");
  await expect(handle).toBeVisible();
  await image.click();
  await settle(page);
  await expect(handle).toBeVisible();
  await expect(page.getByRole("button", { name: "Položaj slike", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Osvježi kao stupce" })).toBeVisible();
});
