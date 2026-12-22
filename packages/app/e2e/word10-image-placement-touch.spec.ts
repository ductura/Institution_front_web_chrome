// WORD 1.0: an actual touch selection and width edit, not a synthetic click
// or a file upload. All manuscript and image data are invented in this test.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const imageHash = createHash("sha256").update(png).digest("hex");
const manuscript = structuredClone(FIXTURE_V4);
for (const node of manuscript.nodes) {
  if (node.type === "heading") node.level = 2;
  if (node.type === "image") node.attachmentSha256 = imageHash;
}
const image = manuscript.nodes.find((node) => node.type === "image")!;
const jcs = canonicalizeJcs(manuscript);

test.use({ hasTouch: true, isMobile: true });
for (const [width, height] of [[320, 568], [390, 844], [430, 900]] as const) {
  test(`touch opens image placement and retains the edited width through rotation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const fake = generatedServer("puno");
    await page.route("**/api/v1/**", (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (path === "/api/v1/evidence/commit") return;
      if (path === `/api/v1/work-attachments/${image.attachmentId}`) return route.fulfill({ json: {
        attachmentId: image.attachmentId, attachmentSha256: imageHash, imageBase64: png.toString("base64"),
        mediaType: "image/png", byteSize: png.length, pixelWidth: 1, pixelHeight: 1,
      } });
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

    const figure = editor.locator("[data-image]");
    const widthHandle = figure.locator("[data-image-resize]");
    const placement = page.getByRole("button", { name: "Položaj slike", exact: true });
    const previousWidth = String(image.widthPercent);
    await expect(widthHandle).toHaveAttribute("aria-valuenow", previousWidth);
    await expect(placement).not.toBeVisible();
    await figure.getByRole("img").tap();
    await expect(placement).toBeVisible();
    await placement.tap();

    const sheet = page.getByRole("dialog", { name: "Položaj slike", exact: true });
    const slider = sheet.getByRole("slider");
    const apply = sheet.getByRole("button", { name: "Primijeni položaj i širinu", exact: true });
    await expect(slider).toHaveValue(previousWidth);
    await expect(apply).toBeDisabled();
    await slider.scrollIntoViewIfNeeded();
    const box = await slider.boundingBox();
    expect(box).not.toBeNull();
    await slider.tap({ position: { x: Math.round(box!.width * 0.32), y: Math.round(box!.height / 2) } });
    const newWidth = await slider.inputValue();
    expect(Number(newWidth)).toBeLessThan(image.widthPercent);
    // A local preview isn't a document edit before confirmation.
    await expect(widthHandle).toHaveAttribute("aria-valuenow", previousWidth);
    await apply.tap();
    await expect(sheet).not.toBeVisible();
    await expect(widthHandle).toHaveAttribute("aria-valuenow", newWidth);

    for (const viewport of [{ width: height, height: width }, { width, height }]) {
      await page.setViewportSize(viewport);
      await expect(widthHandle).toHaveAttribute("aria-valuenow", newWidth);
    }
    await editor.focus();
    await page.keyboard.press("Control+z");
    await expect(widthHandle).toHaveAttribute("aria-valuenow", previousWidth);
  });
}
